import type { DayData } from './dayStore'

export const MOMENTOS = [
  { id: 'breakfast', nome: 'Pequeno-almoço' },
  { id: 'lunch', nome: 'Almoço' },
  { id: 'dinner', nome: 'Jantar' },
  { id: 'snacks', nome: 'Lanches' },
] as const

export type Momento = (typeof MOMENTOS)[number]['id']
export type ItemRefeicao = Record<string, unknown>
export type Refeicoes = Record<string, unknown>
export type Sugestao = { nome: string; kcal: number }

export function lerRefeicoes(dia: DayData): Refeicoes {
  const m = dia.meals
  return m && typeof m === 'object' && !Array.isArray(m) ? (m as Refeicoes) : {}
}

export function itensDe(refeicoes: Refeicoes, momento: Momento): ItemRefeicao[] {
  const lista = refeicoes[momento]
  return Array.isArray(lista) ? lista.filter((x) => x && typeof x === 'object') : []
}

export function nomeDe(item: ItemRefeicao): string {
  return typeof item.name === 'string' ? item.name : ''
}

export function kcalDe(item: ItemRefeicao): number {
  const n = Number.parseFloat(String(item.cal))
  return Number.isFinite(n) ? n : 0
}

function chave(nome: string): string {
  return nome.trim().toLowerCase()
}

export function adicionar(refeicoes: Refeicoes, momento: Momento, nome: string, kcal: string | number, aiCalc = false, hora?: string): Refeicoes {
  const limpo = nome.trim()
  if (!limpo) return refeicoes
  const cal = Math.max(0, Number.parseInt(String(kcal), 10) || 0)
  return { ...refeicoes, [momento]: [...itensDe(refeicoes, momento), { name: limpo, cal, aiCalc, ...(hora ? { hora } : {}) }] }
}

export function remover(refeicoes: Refeicoes, momento: Momento, indice: number): Refeicoes {
  return { ...refeicoes, [momento]: itensDe(refeicoes, momento).filter((_, i) => i !== indice) }
}

export function reporItem(refeicoes: Refeicoes, momento: Momento, indice: number, item: ItemRefeicao): Refeicoes {
  const itens = itensDe(refeicoes, momento)
  return { ...refeicoes, [momento]: [...itens.slice(0, indice), item, ...itens.slice(indice)] }
}

// ── Favoritas: uma refeição habitual, com um ou mais alimentos, registada de uma vez ──

export type Favorita = { id: string; nome: string; momento: Momento; itens: Sugestao[] }

export function lerFavoritas(v: unknown): Favorita[] {
  if (!Array.isArray(v)) return []
  return v.filter((f): f is Favorita => !!f && typeof f.id === 'string' && typeof f.nome === 'string' && MOMENTOS.some((m) => m.id === f.momento) && Array.isArray(f.itens))
}

// A mesma combinação não fica guardada duas vezes.
export function guardarFavorita(favoritas: Favorita[], refeicoes: Refeicoes, momento: Momento, id: string): Favorita[] {
  const itens = itensDe(refeicoes, momento).map((i) => ({ nome: nomeDe(i), kcal: kcalDe(i) })).filter((i) => i.nome)
  if (!itens.length) return favoritas
  const assinatura = (l: Sugestao[]) => l.map((i) => chave(i.nome)).sort().join('|')
  if (favoritas.some((f) => f.momento === momento && assinatura(f.itens) === assinatura(itens))) return favoritas
  const nome = itens.map((i) => i.nome).join(' + ')
  return [...favoritas, { id, nome: nome.length > 50 ? `${nome.slice(0, 49)}…` : nome, momento, itens }]
}

export function aplicarFavorita(refeicoes: Refeicoes, f: Favorita, hora?: string): Refeicoes {
  return f.itens.reduce((r, i) => adicionar(r, f.momento, i.nome, i.kcal, false, hora), refeicoes)
}

// Copia do dia anterior só o que ainda não está registado neste dia.
export function repetir(hoje: Refeicoes, anterior: Refeicoes, momento: Momento): { refeicoes: Refeicoes; adicionadas: number } {
  const existentes = new Set(itensDe(hoje, momento).map((m) => chave(nomeDe(m))))
  const novos: ItemRefeicao[] = []
  for (const m of itensDe(anterior, momento)) {
    const k = chave(nomeDe(m))
    if (!k || existentes.has(k)) continue
    existentes.add(k)
    novos.push({ name: nomeDe(m), cal: kcalDe(m), aiCalc: false })
  }
  if (!novos.length) return { refeicoes: hoje, adicionadas: 0 }
  return { refeicoes: { ...hoje, [momento]: [...itensDe(hoje, momento), ...novos] }, adicionadas: novos.length }
}

// O que comes mais vezes neste momento do dia e ainda não registaste hoje.
export function sugerir(dias: DayData[], hoje: Refeicoes, momento: Momento, limite = 4): Sugestao[] {
  const jaHoje = new Set(itensDe(hoje, momento).map((m) => chave(nomeDe(m))))
  const contagem = new Map<string, Sugestao & { vezes: number; ultimo: number }>()
  dias.forEach((dia, ordem) => {
    for (const m of itensDe(lerRefeicoes(dia), momento)) {
      const nome = nomeDe(m).trim()
      const k = chave(nome)
      if (!k || jaHoje.has(k)) continue
      const atual = contagem.get(k) ?? { nome, kcal: 0, vezes: 0, ultimo: ordem }
      atual.vezes += 1
      atual.ultimo = Math.max(atual.ultimo, ordem)
      atual.kcal = atual.kcal || kcalDe(m)
      contagem.set(k, atual)
    }
  })
  return [...contagem.values()]
    .sort((a, b) => b.vezes - a.vezes || b.ultimo - a.ultimo)
    .slice(0, limite)
    .map(({ nome, kcal }) => ({ nome, kcal }))
}
