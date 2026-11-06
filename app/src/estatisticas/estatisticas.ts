import type { DayData } from '../dados/dayStore'
import { paraNumero, horasDeSono, type DiaDatado } from '../dados/pesoSono'
import { lerRefeicoes, itensDe, kcalDe, nomeDe, MOMENTOS } from '../dados/refeicoes'
import { somarDias } from '../dados/resumoDia'
import { calcularDia } from '../dados/trabalho'

export type Ponto = { data: string; valor: number | null }

function positivo(n: number | null): number | null {
  return n !== null && n > 0 ? n : null
}

export function kcalDoDia(d: DayData): number {
  const r = lerRefeicoes(d)
  return MOMENTOS.reduce((s, m) => s + itensDe(r, m.id).reduce((t, i) => t + kcalDe(i), 0), 0)
}

export const METRICAS: Record<string, (d: DayData) => number | null> = {
  peso: (d) => paraNumero(d.weight),
  kcal: (d) => positivo(kcalDoDia(d)),
  agua: (d) => positivo(Number.parseFloat(String(d.waterCount)) || 0),
  sono: (d) => positivo(horasDeSono(d.bedtime, d.waketime)),
  km: (d) => paraNumero(d.treadmillDistance),
  trabalho: (d) => {
    const dia = calcularDia(d)
    return dia && !dia.invalido ? positivo(dia.trabalhado / 60) : null
  },
}

// Um ponto por dia, com null nos dias sem registo: um dia em falta não é um zero.
export function serie(dias: DiaDatado[], ate: string, nDias: number, metrica: (d: DayData) => number | null): Ponto[] {
  const porData = new Map(dias.map((d) => [d.data, d.dados]))
  return Array.from({ length: nDias }, (_, i) => {
    const data = somarDias(ate, i - nDias + 1)
    const dia = porData.get(data)
    return { data, valor: dia ? metrica(dia) : null }
  })
}

export function resumoSerie(pontos: Ponto[]): { dias: number; media: number | null; total: number; primeiro: number | null; ultimo: number | null } {
  const v = pontos.map((p) => p.valor).filter((x): x is number => x !== null)
  const total = v.reduce((s, x) => s + x, 0)
  return { dias: v.length, media: v.length ? total / v.length : null, total, primeiro: v[0] ?? null, ultimo: v[v.length - 1] ?? null }
}

// Compara os últimos 7 dias com os 7 anteriores. Os pontos vêm por ordem de data, sem falhas.
export function tendencia(pontos: Ponto[]): { media: number; diferenca: number | null } | null {
  const media7 = (p: Ponto[]) => {
    const v = p.map((x) => x.valor).filter((x): x is number => x !== null)
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null
  }
  const atual = media7(pontos.slice(-7))
  if (atual === null) return null
  const anterior = media7(pontos.slice(-14, -7))
  return { media: atual, diferenca: anterior === null ? null : atual - anterior }
}

export function limiteArredondado(max: number): number {
  if (max <= 0) return 1
  const ordem = 10 ** Math.floor(Math.log10(max))
  const r = max / ordem
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * ordem
}

// ── Relatório do mês ──

export type Relatorio = {
  diasNoMes: number
  registos: number
  diasHumor: number
  diasRefeicoes: number
  diasAgua: number
  diasTreino: number
  sono: number[]
  pesos: number[]
  aguas: number[]
  kcals: number[]
  nRefeicoes: number
  treinoMin: number
  treinoKm: number
}

export function relatorioDoMes(dias: DiaDatado[], ano: number, mes: number): Relatorio {
  const prefixo = `${ano}-${String(mes + 1).padStart(2, '0')}-`
  const r: Relatorio = {
    diasNoMes: new Date(ano, mes + 1, 0).getDate(),
    registos: 0, diasHumor: 0, diasRefeicoes: 0, diasAgua: 0, diasTreino: 0,
    sono: [], pesos: [], aguas: [], kcals: [], nRefeicoes: 0, treinoMin: 0, treinoKm: 0,
  }
  for (const { data, dados } of [...dias].sort((a, b) => a.data.localeCompare(b.data))) {
    if (!data.startsWith(prefixo)) continue
    let algum = false
    const h = METRICAS.sono(dados)
    if (h) { r.sono.push(h); algum = true }
    const p = METRICAS.peso(dados)
    if (p) { r.pesos.push(p); algum = true }
    const a = METRICAS.agua(dados)
    if (a) { r.aguas.push(a); r.diasAgua += 1; algum = true }
    const itens = MOMENTOS.flatMap((m) => itensDe(lerRefeicoes(dados), m.id)).filter((i) => nomeDe(i))
    if (itens.length) {
      r.nRefeicoes += itens.length
      r.diasRefeicoes += 1
      algum = true
      const kcal = itens.reduce((s, i) => s + kcalDe(i), 0)
      if (kcal > 0) r.kcals.push(kcal)
    }
    const min = paraNumero(dados.treadmillTime) ?? 0
    const km = paraNumero(dados.treadmillDistance) ?? 0
    if (min > 0 || km > 0) {
      r.diasTreino += 1
      r.treinoMin += min
      r.treinoKm += km
      algum = true
    }
    const humor = dados.moodCheckin as { mood?: unknown } | undefined
    if (humor && typeof humor === 'object' && humor.mood) { r.diasHumor += 1; algum = true }
    if (algum) r.registos += 1
  }
  return r
}

export function media(v: number[]): number | null {
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null
}

export function formatarHorasMin(h: number): string {
  const total = Math.round(h * 60)
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`
}
