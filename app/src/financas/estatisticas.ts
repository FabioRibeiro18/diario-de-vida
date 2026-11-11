import { NEUTRAS, SEM_CATEGORIA, diaInicioDe, mesDaData, mesesComDados, resumirMes, tipoDe, type EstadoFinancas, type Movimento, type Tipo } from './movimentos'
import type { MesOrcamento } from './orcamento'

// Totais por mês vêm de evolucao() (a folha vale mais do que o extrato).
// Categorias e comerciantes só existem nos extratos.

export const anosDe = (meses: string[]) => [...new Set(meses.map((m) => m.slice(0, 4)))].sort()

const doAno = (mes: string, ano: string | null) => !ano || mes.startsWith(ano)

export type ResumoPeriodo = { meses: number; mediaEntradas: number; mediaDespesas: number; diferenca: number; taxa: number; melhor: MesOrcamento | null; pior: MesOrcamento | null }

export function resumoPeriodo(meses: MesOrcamento[]): ResumoPeriodo {
  const entradas = meses.reduce((s, m) => s + m.entradas, 0)
  const despesas = meses.reduce((s, m) => s + m.despesas, 0)
  const ordem = [...meses].sort((a, b) => b.diferenca - a.diferenca)
  return {
    meses: meses.length,
    mediaEntradas: meses.length ? Math.round(entradas / meses.length) : 0,
    mediaDespesas: meses.length ? Math.round(despesas / meses.length) : 0,
    diferenca: entradas - despesas,
    taxa: entradas > 0 ? ((entradas - despesas) / entradas) * 100 : 0,
    melhor: ordem[0] ?? null,
    pior: ordem.length > 1 ? ordem[ordem.length - 1] : null,
  }
}

export type LinhaCategoria = { categoria: string; centimos: number; pct: number; mediaMes: number }

export function despesasPorCategoria(estado: EstadoFinancas, ano: string | null): LinhaCategoria[] {
  const meses = mesesComDados(estado).filter((m) => doAno(m, ano))
  const totais = new Map<string, number>()
  for (const mes of meses) {
    for (const c of resumirMes(estado, mes).despesas.porCategoria) totais.set(c.categoria, (totais.get(c.categoria) ?? 0) + c.centimos)
  }
  const total = [...totais.values()].reduce((s, v) => s + v, 0)
  return [...totais]
    .map(([categoria, centimos]) => ({ categoria, centimos, pct: total ? (centimos / total) * 100 : 0, mediaMes: Math.round(centimos / Math.max(1, meses.length)) }))
    .sort((a, b) => b.centimos - a.centimos)
}

export type LinhaMatriz = { categoria: string; porMes: number[]; total: number; media: number }
export type Matriz = { meses: string[]; linhas: LinhaMatriz[]; totais: number[]; total: number }

// Categorias nas linhas e meses nas colunas, como na folha
export function matrizCategorias(estado: EstadoFinancas, ano: string | null, tipo: Tipo): Matriz {
  const meses = mesesComDados(estado).filter((m) => doAno(m, ano))
  const resumos = meses.map((mes) => {
    const r = resumirMes(estado, mes)
    return tipo === 'despesa' ? r.despesas : r.entradas
  })
  const nomes = [...new Set(resumos.flatMap((r) => r.porCategoria.map((c) => c.categoria)))]
  const linhas = nomes.map((categoria) => {
    const porMes = resumos.map((r) => r.porCategoria.find((c) => c.categoria === categoria)?.centimos ?? 0)
    const total = porMes.reduce((s, v) => s + v, 0)
    return { categoria, porMes, total, media: Math.round(total / Math.max(1, meses.length)) }
  }).sort((a, b) => b.total - a.total)
  const totais = resumos.map((r) => r.total)
  return { meses, linhas, totais, total: totais.reduce((s, v) => s + v, 0) }
}

export function movimentosDaCategoria(estado: EstadoFinancas, categoria: string, ano: string | null, tipo: Tipo): Movimento[] {
  return estado.movimentos
    .filter((m) => doAno(m.data, ano) && tipoDe(m.centimos) === tipo && (m.categoria ?? SEM_CATEGORIA) === categoria)
    .sort((a, b) => b.data.localeCompare(a.data))
}

export function categoriaPorMes(estado: EstadoFinancas, categoria: string, ano: string | null): { mes: string; centimos: number }[] {
  return mesesComDados(estado).filter((m) => doAno(m, ano)).map((mes) => ({
    mes,
    centimos: resumirMes(estado, mes).despesas.porCategoria.find((c) => c.categoria === categoria)?.centimos ?? 0,
  }))
}

export function maioresComerciantes(estado: EstadoFinancas, ano: string | null, maximo = 10): { nome: string; centimos: number; vezes: number }[] {
  const totais = new Map<string, { centimos: number; vezes: number }>()
  for (const m of estado.movimentos) {
    if (!doAno(m.data, ano) || tipoDe(m.centimos) !== 'despesa' || (NEUTRAS as readonly (string | null)[]).includes(m.categoria)) continue
    const t = totais.get(m.comerciante) ?? { centimos: 0, vezes: 0 }
    totais.set(m.comerciante, { centimos: t.centimos + Math.abs(m.centimos), vezes: t.vezes + 1 })
  }
  return [...totais].map(([nome, t]) => ({ nome, ...t })).sort((a, b) => b.centimos - a.centimos).slice(0, maximo)
}

// O mês em curso ainda não acabou: compará-lo daria sempre uma descida enganadora
export function categoriasQueSubiram(estado: EstadoFinancas, ano: string | null, hoje: string, maximo = 3): { mes: string; linhas: { categoria: string; centimos: number; media: number; diferenca: number }[] } | null {
  const meses = mesesComDados(estado).filter((m) => doAno(m, ano) && m < mesDaData(hoje, diaInicioDe(estado)))
  if (meses.length < 2) return null
  const ultimo = meses[meses.length - 1]
  const anteriores = meses.slice(0, -1)
  const totais = new Map<string, number>()
  for (const mes of anteriores) {
    for (const c of resumirMes(estado, mes).despesas.porCategoria) totais.set(c.categoria, (totais.get(c.categoria) ?? 0) + c.centimos)
  }
  const linhas = resumirMes(estado, ultimo).despesas.porCategoria.map((c) => {
    const media = Math.round((totais.get(c.categoria) ?? 0) / anteriores.length)
    return { categoria: c.categoria, centimos: c.centimos, media, diferenca: c.centimos - media }
  }).filter((l) => l.diferenca > 0).sort((a, b) => b.diferenca - a.diferenca).slice(0, maximo)
  return { mes: ultimo, linhas }
}
