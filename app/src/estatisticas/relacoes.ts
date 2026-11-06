import type { DayData } from '../dados/dayStore'
import { lerHumor } from '../dados/humor'
import { formatarNumero, paraNumero, type DiaDatado } from '../dados/pesoSono'
import { somarDias } from '../dados/resumoDia'
import { formatarHorasMin, media, METRICAS } from './estatisticas'

export type Relacao = { texto: string; diasA: number; diasB: number }

// Menos do que isto é coincidência a mais para dizer alguma coisa.
const MIN_DIAS = 5
const SONO_BOM = 7

const treinou = (d: DayData) => (paraNumero(d.treadmillTime) ?? 0) > 0 || (paraNumero(d.treadmillDistance) ?? 0) > 0

function comparar(dias: DayData[], grupo: (d: DayData) => boolean | null, valor: (d: DayData) => number | null, diferencaMinima: number, frase: (a: number, b: number) => string): Relacao | null {
  const a: number[] = []
  const b: number[] = []
  for (const d of dias) {
    const g = grupo(d)
    const v = valor(d)
    if (g === null || v === null) continue
    ;(g ? a : b).push(v)
  }
  if (a.length < MIN_DIAS || b.length < MIN_DIAS) return null
  const ma = media(a)!
  const mb = media(b)!
  return Math.abs(ma - mb) < diferencaMinima ? null : { texto: frase(ma, mb), diasA: a.length, diasB: b.length }
}

export function relacoes(todos: DiaDatado[], hoje: string, janela = 90): Relacao[] {
  const inicio = somarDias(hoje, -(janela - 1))
  const dias = todos.filter((d) => d.data >= inicio && d.data <= hoje).map((d) => d.dados)
  const sonoBom = (d: DayData) => {
    const s = METRICAS.sono(d)
    return s === null ? null : s >= SONO_BOM
  }
  return [
    comparar(dias, treinou, METRICAS.sono, 0.25, (a, b) => `Nos dias com passadeira dormes ${formatarHorasMin(a)}; nos outros, ${formatarHorasMin(b)}.`),
    comparar(dias, sonoBom, METRICAS.kcal, 100, (a, b) => `Depois de dormir 7 h ou mais comes ${formatarNumero(Math.round(a))} kcal; com menos sono, ${formatarNumero(Math.round(b))} kcal.`),
    comparar(dias, sonoBom, lerHumor, 0.3, (a, b) => `O teu humor é ${formatarNumero(a)} em 5 quando dormes 7 h ou mais, e ${formatarNumero(b)} com menos sono.`),
    comparar(dias, treinou, lerHumor, 0.3, (a, b) => `O teu humor é ${formatarNumero(a)} em 5 nos dias com passadeira, e ${formatarNumero(b)} nos outros.`),
  ].filter((r): r is Relacao => r !== null)
}
