import { juntarCampos, juntarPorChave } from './juntar'
import type { Lista, Novo } from './lista'

// Plano Apagão: o kit de emergência da casa, o que fazer durante um corte de luz e a revisão periódica.
// Fica dentro da lista da Casa, por isso é partilhado com quem está na casa.

export type ItemKit = { id: string; nome: string; qtd: string; tem: boolean; validade?: string }
export type PlanoApagao = { kit: ItemKit[]; revistoEm?: string; mesesRevisao?: number }

export const MESES_REVISAO = 6
export const DIAS_AVISO_VALIDADE = 30

// Pensado para esta casa (respostas de 2026-11-08): 2 adultos e um gato, apartamento sem elevador,
// placa elétrica, água da rede sem bomba, frigorífico combinado, carro, medicação diária, 5 dias de reserva.
export const DIAS_RESERVA = 5

// Ids fixos: se os dois computadores começarem o plano ao mesmo tempo, os itens juntam-se em vez de duplicar.
export const KIT_SUGERIDO: ItemKit[] = [
  { id: 'k-agua', nome: 'Água engarrafada para beber', qtd: '20 L (2 L por pessoa por dia, 5 dias)', tem: true },
  { id: 'k-comida', nome: 'Comida que se come sem cozinhar', qtd: 'Para 5 dias: a placa é elétrica', tem: true },
  { id: 'k-abre-latas', nome: 'Abre-latas manual', qtd: '1', tem: false },
  { id: 'k-lanternas', nome: 'Lanternas', qtd: '2 frontais e 1 de mão', tem: true },
  { id: 'k-pilhas', nome: 'Pilhas de reserva', qtd: 'Das medidas das lanternas e do rádio', tem: false },
  { id: 'k-radio', nome: 'Rádio a pilhas', qtd: '1', tem: true },
  { id: 'k-powerbank', nome: 'Powerbanks atuais', qtd: 'Fracas: só para emergência', tem: true },
  { id: 'k-powerbank-forte', nome: 'Powerbank de 20 000 mAh', qtd: '1, dá vários carregamentos aos dois telemóveis', tem: false },
  { id: 'k-carro-usb', nome: 'Carregador USB para o carro', qtd: '1 (confirma se já tens)', tem: false },
  { id: 'k-dinheiro', nome: 'Dinheiro em notas e moedas', qtd: 'Para 5 dias', tem: true },
  { id: 'k-medicamentos', nome: 'Medicação diária de reserva', qtd: '1 semana além da caixa em uso', tem: false },
  { id: 'k-socorros', nome: 'Kit de primeiros socorros', qtd: '1', tem: false },
  { id: 'k-isqueiro', nome: 'Isqueiro ou fósforos', qtd: '1', tem: false },
  { id: 'k-mantas', nome: 'Mantas à mão', qtd: '1 por pessoa', tem: false },
  { id: 'k-gato-racao', nome: 'Ração extra do gato', qtd: '5 dias além da do dia a dia', tem: true },
  { id: 'k-gato-agua', nome: 'Água para o gato', qtd: '2 L', tem: false },
  { id: 'k-gato-areia', nome: 'Areia do gato de reserva', qtd: '1 saco (confirma se já tens)', tem: false },
  { id: 'k-documentos', nome: 'Saco à prova de água para documentos', qtd: 'Com cópia dos documentos e da lista da medicação', tem: false },
]

export const PASSOS_APAGAO: { titulo: string; detalhe: string }[] = [
  { titulo: 'Confirma se é só em casa', detalhe: 'Vê o quadro elétrico e se os vizinhos e a rua também estão sem luz.' },
  { titulo: 'Liga o rádio a pilhas', detalhe: 'É por aí que chegam as indicações oficiais (Antena 1 e Proteção Civil).' },
  { titulo: 'Desliga os aparelhos da tomada', detalhe: 'Evita estragos quando a luz voltar. Deixa uma luz ligada para saberes quando volta.' },
  { titulo: 'Mantém o frigorífico fechado', detalhe: 'O frigorífico aguenta cerca de 4 horas e o congelador do combinado cerca de 24, se não os abrires. Come primeiro o que está no frigorífico.' },
  { titulo: 'Come o que não precisa de fogão', detalhe: 'A placa é elétrica. Nada de fogareiros ou grelhadores dentro de casa: libertam monóxido de carbono.' },
  { titulo: 'Toma a medicação à hora de sempre', detalhe: 'Usa a reserva do kit se a farmácia estiver fechada. Sem luz, as farmácias podem não conseguir vender.' },
  { titulo: 'Poupa a bateria do telemóvel', detalhe: 'Modo de poupança, só chamadas essenciais, um telemóvel de cada vez. Liga o 112 só em emergência.' },
  { titulo: 'Carrega os telemóveis no carro', detalhe: 'Com o carro ao ar livre; nunca com o motor ligado numa garagem fechada.' },
  { titulo: 'Nas escadas, usa a lanterna frontal', detalhe: 'Ficas com as mãos livres para o corrimão. Prefere lanternas a velas.' },
  { titulo: 'Cuida do gato', detalhe: 'Água fresca à mão e um sítio calmo; a areia de reserva evita sair à procura.' },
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

export function emFalta(p: PlanoApagao): ItemKit[] {
  return p.kit.filter((x) => !x.tem)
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
