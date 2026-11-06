import type { KeyValue } from '../dados/dayStore'
import type { PedirIa } from '../ia/ia'
import { extrairJson } from '../ia/ia'
import { nomeComerciante, type ExtratoLido } from './extratoBpi'

// Baseadas nas linhas da folha Despesas. Podem não corresponder uma a uma:
// a ligação à folha terá de indicar para onde vai cada categoria.
export const CATEGORIAS = [
  'Renda/hipoteca', 'Eletricidade', 'Água', 'Gatos', 'NOS Telemóveis, TV e NET', 'Compras', 'Comida', 'Seguro',
  'Despesas com automóvel', 'Netflix+Amazon', 'Empregada', 'Cuidados pessoais', 'Lazer',
  'Diversos', 'Stocks', 'Certificados de Aforro', 'Condomínio',
] as const

export const NAO_DESPESA = ['Rendimento', 'Transferência interna', 'Crédito', 'Ignorar'] as const

export function categoriasDe(estado: EstadoFinancas): string[] {
  return [...CATEGORIAS, ...estado.extra, ...NAO_DESPESA]
}

export type Movimento = {
  id: string
  data: string
  descricao: string
  comerciante: string
  centimos: number
  categoria: string | null
  origem: 'regra' | 'ia' | 'manual' | null
}

export type EstadoFinancas = { movimentos: Movimento[]; regras: Record<string, string>; extra: string[] }

const REGRAS_BASE: [RegExp, string][] = [
  [/burger king|mcdonald|\bkfc\b|pizza|telepizza|restaurante|pastelaria|padaria|tasca|taberna|sushi|uber eats|glovo|bolt food|starbucks/, 'Comida'],
  [/continente|pingo doce|lidl|mercadona|auchan|minipreco|intermarche|aldi/, 'Compras'],
  [/seguro|fidelidade|ageas|tranquilidade|allianz|liberty|zurich/, 'Seguro'],
  [/\bedp\b|endesa|goldenergy|galp power/, 'Eletricidade'],
  [/\bnos\b.*(comunic|telem)|nos comunicacoes/, 'NOS Telemóveis, TV e NET'],
  [/netflix|prime video|amazon prime/, 'Netflix+Amazon'],
  [/\bgalp\b|\bbp\b|repsol|cepsa|via verde|\bprio\b/, 'Despesas com automóvel'],
  [/aguas? (de|do)|epal|smas/, 'Água'],
  [/condominio/, 'Condomínio'],
  [/farmacia|wells|cabeleireiro|barbeiro/, 'Cuidados pessoais'],
  [/veterinari|zooplus|kiwoko/, 'Gatos'],
]

export function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()
}

// Tira números variáveis, para o mesmo comerciante ter sempre a mesma chave.
export function chaveComerciante(nome: string): string {
  return normalizar(nome).replace(/[0-9]+/g, '').replace(/[^a-z& ]/g, ' ').replace(/\s+/g, ' ').trim()
}

const GENERICAS = new Set(['trf', 'transf', 'transferencia', 'pag', 'pagamento', 'pagto', 'compra', 'mb', 'way', 'dd', 'debito', 'direto', 'lev', 'levantamento', 'de', 'do', 'da', 'a', 'o', 'e'])

// As duas primeiras palavras identificam a marca: «burger king colombo» e
// «burger king amoreiras» partilham o que a app aprendeu.
export function chavePrincipal(nome: string): string {
  const palavras = chaveComerciante(nome).split(' ').filter(Boolean)
  const uteis = palavras.filter((p) => !GENERICAS.has(p))
  return (uteis.length ? uteis : palavras).slice(0, 2).join(' ')
}

export function categoriaPorRegra(comerciante: string, regras: Record<string, string>): string | null {
  const chave = chaveComerciante(comerciante)
  const aprendida = regras[chave] ?? regras[chavePrincipal(comerciante)]
  if (aprendida) return aprendida
  return REGRAS_BASE.find(([re]) => re.test(chave))?.[1] ?? null
}

// O saldo entra no identificador: distingue duas compras iguais no mesmo dia,
// e o mesmo movimento em extratos repetidos fica com o mesmo identificador.
function idDoMovimento(data: string, descricao: string, centimos: number, saldo: number): string {
  return `${data}|${centimos}|${saldo}|${normalizar(descricao)}`
}

export function importarExtrato(estado: EstadoFinancas, extrato: ExtratoLido): { estado: EstadoFinancas; novos: number; repetidos: number } {
  const existentes = new Set(estado.movimentos.map((m) => m.id))
  const novos: Movimento[] = []
  for (const l of extrato.movimentos) {
    const id = idDoMovimento(l.data, l.descricao, l.centimos, l.saldoCentimos)
    if (existentes.has(id)) continue
    existentes.add(id)
    const comerciante = nomeComerciante(l.descricao)
    const categoria = categoriaPorRegra(comerciante, estado.regras)
    novos.push({ id, data: l.data, descricao: l.descricao, comerciante, centimos: l.centimos, categoria, origem: categoria ? 'regra' : null })
  }
  return {
    estado: { ...estado, movimentos: [...estado.movimentos, ...novos].sort((a, b) => a.data.localeCompare(b.data)) },
    novos: novos.length,
    repetidos: extrato.movimentos.length - novos.length,
  }
}

// A escolha manual ensina a app e aplica-se aos restantes do mesmo comerciante,
// sem mexer noutras escolhas manuais.
export function classificar(estado: EstadoFinancas, id: string, categoria: string): EstadoFinancas {
  const alvo = estado.movimentos.find((m) => m.id === id)
  if (!alvo) return estado
  const chave = chavePrincipal(alvo.comerciante)
  return {
    ...estado,
    regras: chave ? { ...estado.regras, [chave]: categoria } : estado.regras,
    movimentos: estado.movimentos.map((m) => {
      if (m.id === id) return { ...m, categoria, origem: 'manual' as const }
      if (chave && chavePrincipal(m.comerciante) === chave && m.origem !== 'manual') return { ...m, categoria, origem: 'regra' as const }
      return m
    }),
  }
}

// Categorias de contas específicas: um modelo pequeno atribui-as ao acaso, por isso
// só as aceitamos se o nome do comerciante der uma pista. Sem pista, fica por classificar.
const EXIGE_PISTA: Record<string, RegExp> = {
  'Renda/hipoteca': /renda|hipotec|senhorio|habitacao/,
  Eletricidade: /edp|endesa|iberdrola|goldenergy|galp power|eletric|electric|energia/,
  'Água': /agua|epal|smas/,
  Gatos: /veterin|zoo|kiwoko|pet/,
  'NOS Telemóveis, TV e NET': /\bnos\b/,
  Seguro: /seguro|fidelidade|ageas|tranquilidade|allianz|liberty|zurich/,
  'Netflix+Amazon': /netflix|prime|amazon/,
  Empregada: /empregada|limpeza/,
  Stocks: /degiro|xtb|trading|corretora|broker|revolut/,
  'Certificados de Aforro': /aforro|igcp/,
  'Condomínio': /condomin/,
  Rendimento: /ordenado|salario|vencimento|remunera/,
  'Transferência interna': /trf|transf/,
  'Crédito': /credito|prestacao|emprest|cofidis|cetelem/,
}

export function sugestaoAceitavel(chave: string, categoria: string): boolean {
  return !EXIGE_PISTA[categoria] || EXIGE_PISTA[categoria].test(chave)
}

function promptCategorias(estado: EstadoFinancas): string {
  const proprias = estado.extra.length ? ` Categorias próprias da família: ${estado.extra.join('; ')}.` : ''
  return `Classificas movimentos bancários de uma família portuguesa. Responde APENAS em JSON: {"sugestoes":[{"i":0,"categoria":"..."}]}.
Categorias permitidas: ${categoriasDe(estado).join('; ')}.${proprias}
Significado: Comida = restaurantes, cafés, fast food e entregas de comida (por exemplo Burger King, McDonald's, pastelarias). Compras = supermercados. Lazer = cinema, viagens, compras de lazer. Despesas com automóvel = combustível, portagens, oficina. Cuidados pessoais = farmácia, cabeleireiro.
Usa Renda/hipoteca, Eletricidade, Água, Seguro, Condomínio ou Crédito só quando o nome o indicar claramente. Se não tiveres a certeza, usa "Diversos".${exemplos(estado)}`
}

// As correções anteriores servem de exemplo para comerciantes parecidos.
function exemplos(estado: EstadoFinancas): string {
  const lista = Object.entries(estado.regras).slice(-40)
  return lista.length ? `\nExemplos corrigidos por esta família, a seguir:\n${lista.map(([c, cat]) => `${c} => ${cat}`).join('\n')}` : ''
}

// Só envia os nomes dos comerciantes, nunca valores nem saldos.
export async function sugerirCategorias(estado: EstadoFinancas, pedirLocal: PedirIa, tamanho = 25): Promise<{ estado: EstadoFinancas; sugeridos: number }> {
  const porChave = new Map<string, string>()
  for (const m of estado.movimentos) {
    if (!m.categoria) porChave.set(chaveComerciante(m.comerciante), m.comerciante)
  }
  const chaves = [...porChave.keys()]
  const sugestoes = new Map<string, string>()
  for (let inicio = 0; inicio < chaves.length; inicio += tamanho) {
    const parte = chaves.slice(inicio, inicio + tamanho)
    const texto = await pedirLocal({
      systemPrompt: promptCategorias(estado),
      userPrompt: parte.map((c, i) => `${i}: ${porChave.get(c)}`).join('\n'),
      maxTokens: 1200,
      purpose: 'categorias',
    })
    const r = extrairJson(texto) as { sugestoes?: { i?: unknown; categoria?: unknown }[] }
    for (const s of Array.isArray(r?.sugestoes) ? r.sugestoes : []) {
      const chave = typeof s?.i === 'number' ? parte[s.i] : undefined
      if (chave && typeof s.categoria === 'string' && categoriasDe(estado).includes(s.categoria) && sugestaoAceitavel(chave, s.categoria)) sugestoes.set(chave, s.categoria)
    }
  }
  let sugeridos = 0
  const movimentos = estado.movimentos.map((m) => {
    const c = m.categoria ? undefined : sugestoes.get(chaveComerciante(m.comerciante))
    if (!c) return m
    sugeridos += 1
    return { ...m, categoria: c, origem: 'ia' as const }
  })
  return { estado: { ...estado, movimentos }, sugeridos }
}

// Volta a pedir sugestões: as escolhas manuais e as regras ficam como estão.
export function limparSugestoes(estado: EstadoFinancas): EstadoFinancas {
  return { ...estado, movimentos: estado.movimentos.map((m) => (m.origem === 'ia' ? { ...m, categoria: null, origem: null } : m)) }
}

export function adicionarCategoria(estado: EstadoFinancas, nome: string): EstadoFinancas {
  const limpo = nome.replace(/\s+/g, ' ').trim().slice(0, 40)
  if (!limpo || categoriasDe(estado).some((c) => normalizar(c) === normalizar(limpo))) return estado
  return { ...estado, extra: [...estado.extra, limpo] }
}

export type ResumoMes = {
  entradas: number
  saidas: number
  porCategoria: { categoria: string; centimos: number }[]
  porRever: Movimento[]
  movimentos: Movimento[]
}

// Devoluções abatem à categoria. Transferências internas e a marca «Ignorar» não contam.
export function resumirMes(estado: EstadoFinancas, mes: string): ResumoMes {
  const movimentos = estado.movimentos.filter((m) => m.data.startsWith(mes))
  const totais = new Map<string, number>()
  let entradas = 0
  let saidas = 0
  for (const m of movimentos) {
    if (m.categoria === 'Transferência interna' || m.categoria === 'Ignorar') continue
    if (m.centimos > 0) entradas += m.centimos
    else saidas += -m.centimos
    if (m.categoria && !(NAO_DESPESA as readonly string[]).includes(m.categoria)) {
      totais.set(m.categoria, (totais.get(m.categoria) ?? 0) - m.centimos)
    }
  }
  return {
    entradas,
    saidas,
    porCategoria: [...totais].map(([categoria, centimos]) => ({ categoria, centimos })).filter((c) => c.centimos > 0).sort((a, b) => b.centimos - a.centimos),
    // Só pede ajuda quando não sabe: as outras sugestões ficam visíveis na lista completa.
    porRever: movimentos.filter((m) => !m.categoria || (m.origem === 'ia' && m.categoria === 'Diversos')),
    movimentos,
  }
}

export function mesesComDados(estado: EstadoFinancas): string[] {
  return [...new Set(estado.movimentos.map((m) => m.data.slice(0, 7)))].sort()
}

// Guarda só neste computador: estes dados não vão para a nuvem.
export function lerEstado(storage: KeyValue, uid: string): EstadoFinancas {
  try {
    const v = JSON.parse(storage.getItem(`dv2:${uid}:financas`) ?? 'null') as Partial<EstadoFinancas> | null
    if (v && Array.isArray(v.movimentos)) {
      // Categoria que mudou de nome; as outras, escolhidas pela pessoa, ficam como estão.
      const novoNome = (c: string | null) => (c === 'Seguro Carro' ? 'Seguro' : c)
      return {
        movimentos: v.movimentos.map((m) => ({ ...m, categoria: novoNome(m.categoria) })),
        regras: Object.fromEntries(Object.entries(v.regras ?? {}).map(([k, c]) => [k, novoNome(c) as string])),
        extra: Array.isArray(v.extra) ? v.extra : [],
      }
    }
  } catch {
    // cópia corrompida: importa-se de novo a partir dos extratos
  }
  return { movimentos: [], regras: {}, extra: [] }
}

export function guardarEstado(storage: KeyValue, uid: string, estado: EstadoFinancas): void {
  storage.setItem(`dv2:${uid}:financas`, JSON.stringify(estado))
}
