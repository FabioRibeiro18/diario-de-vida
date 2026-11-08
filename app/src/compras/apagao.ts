import { juntarCampos, juntarPorChave } from './juntar'
import type { Lista, Novo } from './lista'

// Plano Apagão: o kit de emergência da casa, o que fazer durante um corte de luz e a revisão periódica.
// Fica dentro da lista da Casa, por isso é partilhado com quem está na casa.

export type ItemKit = { id: string; nome: string; qtd: string; tem: boolean; validade?: string }
export type PlanoApagao = { kit: ItemKit[]; revistoEm?: string; mesesRevisao?: number }

export const MESES_REVISAO = 6
export const DIAS_AVISO_VALIDADE = 30

// Ids fixos: se os dois computadores começarem o plano ao mesmo tempo, os itens juntam-se em vez de duplicar.
export const KIT_SUGERIDO: ItemKit[] = [
  { id: 'k-agua', nome: 'Água engarrafada', qtd: '3 L por pessoa por dia, para 3 dias', tem: false },
  { id: 'k-comida', nome: 'Comida que não precisa de frio nem de fogão', qtd: 'Para 3 dias (enlatados, bolachas, frutos secos)', tem: false },
  { id: 'k-abre-latas', nome: 'Abre-latas manual', qtd: '1', tem: false },
  { id: 'k-lanternas', nome: 'Lanternas', qtd: '1 por pessoa', tem: false },
  { id: 'k-pilhas', nome: 'Pilhas de reserva', qtd: 'Para lanternas e rádio', tem: false },
  { id: 'k-radio', nome: 'Rádio a pilhas', qtd: '1', tem: false },
  { id: 'k-powerbank', nome: 'Powerbank carregado', qtd: '1 ou 2', tem: false },
  { id: 'k-dinheiro', nome: 'Dinheiro em notas e moedas', qtd: 'Para alguns dias', tem: false },
  { id: 'k-medicamentos', nome: 'Medicamentos habituais', qtd: 'Para 1 semana', tem: false },
  { id: 'k-socorros', nome: 'Kit de primeiros socorros', qtd: '1', tem: false },
  { id: 'k-isqueiro', nome: 'Isqueiro ou fósforos', qtd: '1', tem: false },
  { id: 'k-mantas', nome: 'Mantas ou cobertores', qtd: '1 por pessoa', tem: false },
  { id: 'k-documentos', nome: 'Cópia dos documentos importantes', qtd: 'Num saco à prova de água', tem: false },
  { id: 'k-apito', nome: 'Apito', qtd: '1', tem: false },
]

export const PASSOS_APAGAO: { titulo: string; detalhe: string }[] = [
  { titulo: 'Confirma se é só em casa', detalhe: 'Vê o quadro elétrico e se os vizinhos e a rua também estão sem luz.' },
  { titulo: 'Liga o rádio a pilhas', detalhe: 'É por aí que chegam as indicações oficiais (Antena 1 e Proteção Civil).' },
  { titulo: 'Desliga os aparelhos da tomada', detalhe: 'Evita estragos quando a luz voltar. Deixa uma luz ligada para saberes quando volta.' },
  { titulo: 'Mantém o frigorífico e a arca fechados', detalhe: 'O frigorífico aguenta cerca de 4 horas; uma arca cheia, cerca de 48 horas.' },
  { titulo: 'Poupa a bateria do telemóvel', detalhe: 'Modo de poupança, só chamadas essenciais. Liga o 112 só em emergência.' },
  { titulo: 'Prefere lanternas a velas', detalhe: 'Se usares velas, nunca as deixes sem vigilância.' },
  { titulo: 'Nada de fogareiros ou geradores dentro de casa', detalhe: 'Libertam monóxido de carbono, que não se vê nem se cheira.' },
  { titulo: 'Evita elevadores e vê como estão os vizinhos', detalhe: 'Sobretudo pessoas idosas ou que vivem sozinhas.' },
  { titulo: 'Quando a luz voltar, liga os aparelhos aos poucos', detalhe: 'Deita fora a comida do frigorífico que tenha aquecido durante horas.' },
]

export function planoDe(lista: Lista): PlanoApagao {
  return lista.apagao ?? { kit: KIT_SUGERIDO }
}

function comPlano(lista: Lista, f: (p: PlanoApagao) => PlanoApagao): Lista {
  return { ...lista, apagao: f(planoDe(lista)) }
}

export function alterarItemKit(lista: Lista, id: string, mudanca: Partial<Omit<ItemKit, 'id'>>): Lista {
  return comPlano(lista, (p) => ({
    ...p,
    kit: p.kit.map((x) => {
      if (x.id !== id) return x
      const novo = { ...x, ...mudanca }
      if (!novo.validade) delete novo.validade
      return novo
    }),
  }))
}

export function adicionarItemKit(lista: Lista, nome: string, qtd: string, novo: Novo): Lista {
  const limpo = nome.trim()
  if (!limpo) return lista
  return comPlano(lista, (p) => ({ ...p, kit: [...p.kit, { id: novo.id, nome: limpo, qtd: qtd.trim(), tem: false }] }))
}

export function removerItemKit(lista: Lista, id: string): Lista {
  return comPlano(lista, (p) => ({ ...p, kit: p.kit.filter((x) => x.id !== id) }))
}

export function marcarRevisto(lista: Lista, hoje: string): Lista {
  return comPlano(lista, (p) => ({ ...p, revistoEm: hoje }))
}

export function definirMesesRevisao(lista: Lista, meses: number): Lista {
  return comPlano(lista, (p) => ({ ...p, mesesRevisao: Math.min(24, Math.max(1, Math.round(meses))) }))
}

// Datas em AAAA-MM-DD; o dia mantém-se, ou passa para o último do mês se não existir (31 de agosto + 6 meses → 28 de fevereiro).
export function somarMeses(data: string, meses: number): string {
  const [a, m, d] = data.split('-').map(Number)
  const total = a * 12 + (m - 1) + meses
  const ano = Math.floor(total / 12)
  const mes = (total % 12) + 1
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  return `${ano}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000)
}

export function proximaRevisao(p: PlanoApagao): string | null {
  return p.revistoEm ? somarMeses(p.revistoEm, p.mesesRevisao ?? MESES_REVISAO) : null
}

export type EstadoValidade = 'passou' | 'a-acabar'

export function estadoValidade(x: ItemKit, hoje: string): EstadoValidade | null {
  if (!x.validade) return null
  const dias = diasEntre(hoje, x.validade)
  if (dias < 0) return 'passou'
  return dias <= DIAS_AVISO_VALIDADE ? 'a-acabar' : null
}

export type AvisosApagao = { revisao: 'nunca' | 'em-atraso' | null; validades: { item: ItemKit; estado: EstadoValidade }[]; emFalta: number }

export function avisosApagao(p: PlanoApagao, hoje: string): AvisosApagao {
  const proxima = proximaRevisao(p)
  const validades = p.kit.flatMap((item) => {
    const estado = estadoValidade(item, hoje)
    return estado ? [{ item, estado }] : []
  })
  return {
    revisao: !proxima ? 'nunca' : proxima <= hoje ? 'em-atraso' : null,
    validades,
    emFalta: p.kit.filter((x) => !x.tem).length,
  }
}

const DATA = /^\d{4}-\d{2}-\d{2}$/

export function validarApagao(v: unknown): PlanoApagao | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { kit, revistoEm, mesesRevisao } = v as Partial<PlanoApagao>
  if (!Array.isArray(kit)) return undefined
  return {
    kit: kit.filter((x) => x && typeof x.id === 'string' && typeof x.nome === 'string').map((x) => ({
      id: x.id,
      nome: x.nome,
      qtd: typeof x.qtd === 'string' ? x.qtd : '',
      tem: x.tem === true,
      ...(typeof x.validade === 'string' && DATA.test(x.validade) ? { validade: x.validade } : {}),
    })),
    ...(typeof revistoEm === 'string' && DATA.test(revistoEm) ? { revistoEm } : {}),
    ...(Number(mesesRevisao) >= 1 ? { mesesRevisao: Number(mesesRevisao) } : {}),
  }
}

export function juntarApagao(base: PlanoApagao | undefined, local: PlanoApagao | undefined, remota: PlanoApagao | undefined): PlanoApagao | undefined {
  if (!local) return remota
  if (!remota) return local
  const kit = juntarPorChave(base?.kit ?? [], local.kit, remota.kit, (x) => x.id)
  const resto = juntarCampos(
    base ? { revistoEm: base.revistoEm, mesesRevisao: base.mesesRevisao } : undefined,
    { revistoEm: local.revistoEm, mesesRevisao: local.mesesRevisao },
    { revistoEm: remota.revistoEm, mesesRevisao: remota.mesesRevisao },
  )
  // os dois reviram: vale a revisão mais recente
  const revistoEm = [local.revistoEm, remota.revistoEm].filter(Boolean).sort().pop()
  return {
    kit,
    ...(revistoEm ? { revistoEm } : {}),
    ...(resto.mesesRevisao ? { mesesRevisao: resto.mesesRevisao } : {}),
  }
}

// ── Ativar nas definições (por computador) ──

const CHAVE_ATIVO = 'dv2:apagao-ativo'
type KeyValue = { getItem(k: string): string | null; setItem(k: string, v: string): void }

export function lerApagaoAtivo(s: KeyValue): boolean {
  try {
    return s.getItem(CHAVE_ATIVO) === '1'
  } catch {
    return false
  }
}

export function guardarApagaoAtivo(s: KeyValue, ativo: boolean): void {
  try {
    s.setItem(CHAVE_ATIVO, ativo ? '1' : '0')
  } catch {
    // sem armazenamento, a escolha vale só até fechar a app
  }
}
