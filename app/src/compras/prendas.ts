import type { Lista } from './lista'

// Prendas de Natal: área sazonal da Casa. Fica dentro da lista partilhada, por isso
// com a Casa partilhada a Marta e o Fábio veem e mexem nas mesmas prendas.

export type EstadoPrenda = 'ideia' | 'comprada' | 'embrulhada' | 'entregue'
export const ESTADOS_PRENDA: { id: EstadoPrenda; nome: string }[] = [
  { id: 'ideia', nome: 'Ideia' },
  { id: 'comprada', nome: 'Comprada' },
  { id: 'embrulhada', nome: 'Embrulhada' },
  { id: 'entregue', nome: 'Entregue' },
]

export type Prenda = {
  id: string
  ano: number
  /** Para quem é. */
  para: string
  ideia: string
  /** Em cêntimos. */
  preco?: number
  estado: EstadoPrenda
  /** A pessoa já está finalizada: não há mais nada a tratar para ela. */
  fechada?: true
}

/** Orçamento por ano (chave "2026") e por pessoa (chave "2026|mãe"), em cêntimos. */
export type OrcamentoPrendas = Record<string, number>

const ESTADOS = ESTADOS_PRENDA.map((e) => e.id)

/** O Natal de que se trata: em janeiro ainda se fecham as contas do anterior. */
export function anoDasPrendas(hoje: string): number {
  const ano = Number(hoje.slice(0, 4))
  return hoje.slice(5, 7) === '01' ? ano - 1 : ano
}

/** Novembro e dezembro: é altura de ligar a área. */
export function epocaDeNatal(hoje: string): boolean {
  const mes = hoje.slice(5, 7)
  return mes === '11' || mes === '12'
}

export function prendasDoAno(lista: Lista, ano: number): Prenda[] {
  return (lista.prendas ?? []).filter((p) => p.ano === ano)
}

export function adicionarPrenda(lista: Lista, p: Omit<Prenda, 'estado'> & { estado?: EstadoPrenda }): Lista {
  const para = p.para.trim()
  const ideia = p.ideia.trim()
  if (!para) return lista
  const nova: Prenda = { id: p.id, ano: p.ano, para, ideia, estado: p.estado ?? 'ideia', ...(p.preco ? { preco: p.preco } : {}) }
  return { ...lista, prendas: [...(lista.prendas ?? []), nova] }
}

export function alterarPrenda(lista: Lista, id: string, patch: Partial<Omit<Prenda, 'id' | 'ano'>>): Lista {
  return {
    ...lista,
    prendas: (lista.prendas ?? []).map((p) => {
      if (p.id !== id) return p
      const n = { ...p, ...patch }
      if (!n.preco) delete n.preco
      if (!n.fechada) delete n.fechada
      return n
    }),
  }
}

/** Finaliza (ou reabre) todas as prendas dessa pessoa nesse ano. */
export function finalizarPessoa(lista: Lista, ano: number, para: string, finalizar: boolean): Lista {
  const k = para.trim().toLocaleLowerCase('pt-PT')
  return {
    ...lista,
    prendas: (lista.prendas ?? []).map((p) => {
      if (p.ano !== ano || p.para.trim().toLocaleLowerCase('pt-PT') !== k) return p
      if (finalizar) return { ...p, fechada: true }
      const { fechada: _, ...resto } = p
      return resto
    }),
  }
}

export const pessoaFinalizada = (prendas: Prenda[]) => prendas.length > 0 && prendas.every((p) => p.fechada)

export function removerPrenda(lista: Lista, id: string): Lista {
  return { ...lista, prendas: (lista.prendas ?? []).filter((p) => p.id !== id) }
}

export function definirOrcamento(lista: Lista, ano: number, centimos: number | null): Lista {
  const orc = { ...(lista.prendasOrcamento ?? {}) }
  if (centimos && centimos > 0) orc[String(ano)] = centimos
  else delete orc[String(ano)]
  return { ...lista, prendasOrcamento: orc }
}

const chavePessoa = (ano: number, para: string) => `${ano}|${para.trim().toLocaleLowerCase('pt-PT')}`

export function orcamentoDaPessoa(lista: Lista, ano: number, para: string): number | null {
  return lista.prendasOrcamento?.[chavePessoa(ano, para)] ?? null
}

export function definirOrcamentoPessoa(lista: Lista, ano: number, para: string, centimos: number | null): Lista {
  if (!para.trim()) return lista
  const orc = { ...(lista.prendasOrcamento ?? {}) }
  const k = chavePessoa(ano, para)
  if (centimos && centimos > 0) orc[k] = centimos
  else delete orc[k]
  return { ...lista, prendasOrcamento: orc }
}

export type ResumoPrendas = {
  total: number
  porComprar: number
  /** Soma dos preços das que já não são só ideia. */
  gasto: number
  /**
   * O que se conta gastar: por pessoa, o maior entre o orçamento dela e a soma das prendas;
   * se a pessoa está finalizada, só a soma.
   */
  previsto: number
  /** Pessoas ainda por finalizar sem orçamento nem preço. */
  semValor: number
  orcamento: number | null
}

export function resumoPrendas(lista: Lista, ano: number): ResumoPrendas {
  const ps = prendasDoAno(lista, ano)
  return {
    total: ps.length,
    porComprar: ps.filter((p) => p.estado === 'ideia').length,
    gasto: ps.filter((p) => p.estado !== 'ideia').reduce((s, p) => s + (p.preco ?? 0), 0),
    ...porPessoa(ps).reduce(
      (r, g) => {
        const soma = g.prendas.reduce((s, p) => s + (p.preco ?? 0), 0)
        if (pessoaFinalizada(g.prendas)) return { ...r, previsto: r.previsto + soma }
        const orc = orcamentoDaPessoa(lista, ano, g.para) ?? 0
        return { previsto: r.previsto + Math.max(soma, orc), semValor: r.semValor + (soma || orc ? 0 : 1) }
      },
      { previsto: 0, semValor: 0 },
    ),
    orcamento: lista.prendasOrcamento?.[String(ano)] ?? null,
  }
}

/** Agrupa por pessoa, pela ordem em que apareceram. */
export function porPessoa(prendas: Prenda[]): { para: string; prendas: Prenda[] }[] {
  const grupos = new Map<string, { para: string; prendas: Prenda[] }>()
  for (const p of prendas) {
    const k = p.para.trim().toLocaleLowerCase('pt-PT')
    const g = grupos.get(k)
    if (g) g.prendas.push(p)
    else grupos.set(k, { para: p.para, prendas: [p] })
  }
  return [...grupos.values()]
}

/** Nomes já usados noutros anos, para sugerir ao escrever. */
export function pessoasConhecidas(lista: Lista): string[] {
  return porPessoa(lista.prendas ?? []).map((g) => g.para).sort((a, b) => a.localeCompare(b, 'pt-PT'))
}

export function validarPrendas(v: unknown): Prenda[] | undefined {
  if (!Array.isArray(v)) return undefined
  return v
    .filter((p) => p && typeof p.id === 'string' && typeof p.para === 'string' && p.para.trim() && Number.isInteger(p.ano))
    .map((p): Prenda => ({
      id: p.id,
      ano: p.ano,
      para: p.para,
      ideia: typeof p.ideia === 'string' ? p.ideia : '',
      estado: ESTADOS.includes(p.estado) ? p.estado : 'ideia',
      ...(Number.isInteger(p.preco) && p.preco > 0 ? { preco: p.preco } : {}),
      ...(p.fechada === true ? { fechada: true as const } : {}),
    }))
}

export function validarOrcamento(v: unknown): OrcamentoPrendas | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const fora: OrcamentoPrendas = {}
  for (const [k, n] of Object.entries(v)) if (/^\d{4}(\|.+)?$/.test(k) && Number.isInteger(n) && (n as number) > 0) fora[k] = n as number
  return fora
}

// Ligar a área é escolha de cada conta (cada um decide se a quer ver neste computador).
type KeyValue = { getItem(k: string): string | null; setItem(k: string, v: string): void }
const chaveAtivo = (uid: string) => `dv2:prendas-ativo:${uid}`

export function lerPrendasAtivo(s: KeyValue, uid: string): boolean {
  try {
    return s.getItem(chaveAtivo(uid)) === '1'
  } catch {
    return false
  }
}

export function guardarPrendasAtivo(s: KeyValue, uid: string, ativo: boolean): void {
  try {
    s.setItem(chaveAtivo(uid), ativo ? '1' : '0')
  } catch {
    // sem armazenamento, a escolha vale só até fechar a app
  }
}
