import { igual, juntarCampos, juntarPorChave } from '../compras/juntar'
import { ESTADO_VAZIO, normalizarEstado, type Cofre, type EstadoFinancas } from './movimentos'
import type { Orcamento } from './orcamento'

// Finanças partilhadas: tudo é cifrado aqui, com uma chave gerada neste computador, antes de ir
// para a nuvem. A chave passa de pessoa para pessoa e fica no cofre do Windows de cada uma.

export type RemoteFinancas = {
  // null: esta conta não partilha a casa
  ler(): Promise<{ cifrado: string | null; versao: number } | null>
  // null: outro computador gravou entretanto
  gravar(cifrado: string, versao: number): Promise<number | null>
}

export class ChaveErrada extends Error {}

const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ0'

export function gerarChave(): string {
  const texto = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => ALFABETO[b & 31]).join('')
  return texto.match(/.{4}/g)!.join('-')
}

// Aceita o código com minúsculas e sem hífens; devolve-o limpo, ou null se não for um código
export function limparChave(texto: string): string | null {
  const t = texto.toUpperCase().replace(/[\s-]/g, '')
  return /^[2-9A-HJKMNP-Z0]{32}$/.test(t) ? t.match(/.{4}/g)!.join('-') : null
}

async function chaveAes(chave: string) {
  const resumo = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(chave))
  return crypto.subtle.importKey('raw', resumo, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

const paraB64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return btoa(s)
}
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export async function cifrarFinancas(estado: EstadoFinancas, chave: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const dados = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chaveAes(chave), new TextEncoder().encode(JSON.stringify(estado)))
  return JSON.stringify({ v: 1, iv: paraB64(iv), dados: paraB64(new Uint8Array(dados)) })
}

export async function decifrarFinancas(texto: string, chave: string): Promise<EstadoFinancas> {
  try {
    const f = JSON.parse(texto) as { iv: string; dados: string }
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(f.iv) }, await chaveAes(chave), deB64(f.dados))
    return normalizarEstado(new TextDecoder().decode(claro))
  } catch {
    throw new ChaveErrada('O código das Finanças não abre estes dados.')
  }
}

// ── Juntar ──

function juntarOrcamento(b: Orcamento | undefined, l: Orcamento | undefined, r: Orcamento | undefined): Orcamento | undefined {
  if (!l || !r) return l ?? r
  const lista = <T extends object>(f: (o: Orcamento) => T[] | undefined, chave: (x: T) => string) => juntarPorChave(b ? f(b) ?? [] : [], f(l) ?? [], f(r) ?? [], chave)
  const id = (x: { id: string }) => x.id
  const historicoCarteira = lista((o) => o.historicoCarteira, (x) => x.data)
  return {
    ...juntarCampos(b, l, r),
    historico: lista((o) => o.historico, (x) => x.mes),
    objetivos: lista((o) => o.objetivos, id),
    investimentos: lista((o) => o.investimentos, id),
    cobrancas: lista((o) => o.cobrancas, id),
    desejos: lista((o) => o.desejos, id),
    ...(l.historicoCarteira || r.historicoCarteira ? { historicoCarteira: historicoCarteira.sort((x, y) => x.data.localeCompare(y.data)) } : {}),
  }
}

const pares = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => ({ k, v }))

export function juntarFinancas(base: EstadoFinancas, local: EstadoFinancas, remota: EstadoFinancas): EstadoFinancas {
  const movimentos = juntarPorChave(base.movimentos, local.movimentos, remota.movimentos, (m) => m.id).sort((a, b) => a.data.localeCompare(b.data))
  const regras = Object.fromEntries(juntarPorChave(pares(base.regras), pares(local.regras), pares(remota.regras), (x) => x.k).map((x) => [x.k, x.v]))
  const extra = juntarPorChave(base.extra.map((n) => ({ n })), local.extra.map((n) => ({ n })), remota.extra.map((n) => ({ n })), (x) => x.n).map((x) => x.n)
  const orcamento = juntarOrcamento(base.orcamento, local.orcamento, remota.orcamento)
  return { movimentos, regras, extra, ...(orcamento ? { orcamento } : {}) }
}

// ── Sincronizar ──

type Local = { chave: string; base: EstadoFinancas | null }
export type EstadoPartilhaFinancas = 'semCasa' | 'porAtivar' | 'precisaCodigo' | 'ativa'

export function criarSincro(cofre: Cofre, uid: string, remote: RemoteFinancas) {
  const ficheiro = `${uid}-partilha-financas`

  async function lerLocal(): Promise<Local | null> {
    const t = await cofre.ler(ficheiro)
    if (!t) return null
    const v = JSON.parse(t) as Partial<Local>
    return v.chave ? { chave: v.chave, base: v.base ?? null } : null
  }
  const guardarLocal = (l: Local) => cofre.guardar(ficheiro, JSON.stringify(l))

  async function juntarEEnviar(l: Local, estado: EstadoFinancas): Promise<EstadoFinancas> {
    for (let i = 0; i < 4; i += 1) {
      const r = await remote.ler()
      if (!r) return estado
      // com a chave errada para aqui: nunca grava por cima do que não conseguiu ler
      const remota = r.cifrado ? await decifrarFinancas(r.cifrado, l.chave) : null
      const junto = remota ? juntarFinancas(l.base ?? ESTADO_VAZIO, estado, remota) : estado
      if (remota && igual(junto, remota)) {
        await guardarLocal({ ...l, base: junto })
        return junto
      }
      const versao = await remote.gravar(await cifrarFinancas(junto, l.chave), r.versao)
      if (versao === null) continue
      await guardarLocal({ ...l, base: junto })
      return junto
    }
    throw new Error('Outro computador está a gravar. Volta a tentar daqui a pouco.')
  }

  return {
    async estado(): Promise<EstadoPartilhaFinancas> {
      const r = await remote.ler()
      if (!r) return 'semCasa'
      if (await lerLocal()) return 'ativa'
      return r.cifrado ? 'precisaCodigo' : 'porAtivar'
    },
    async chave() {
      return (await lerLocal())?.chave ?? null
    },
    // Quem ativa cria o código e envia o que tem
    async ativar(estado: EstadoFinancas): Promise<{ chave: string; estado: EstadoFinancas }> {
      const chave = gerarChave()
      const junto = await juntarEEnviar({ chave, base: null }, estado)
      await guardarLocal({ chave, base: junto })
      return { chave, estado: junto }
    },
    // Quem entra com o código junta o que tem ao que já está partilhado
    async entrar(codigo: string, estado: EstadoFinancas): Promise<EstadoFinancas> {
      const chave = limparChave(codigo)
      if (!chave) throw new ChaveErrada('Este código não é válido.')
      const junto = await juntarEEnviar({ chave, base: null }, estado)
      await guardarLocal({ chave, base: junto })
      return junto
    },
    // Sem partilha ativa neste computador devolve o mesmo estado
    async sincronizar(estado: EstadoFinancas): Promise<EstadoFinancas> {
      const l = await lerLocal()
      return l ? juntarEEnviar(l, estado) : estado
    },
  }
}
export type SincroFinancas = ReturnType<typeof criarSincro>
