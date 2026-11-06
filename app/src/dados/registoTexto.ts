import type { DayData } from './dayStore'
import { adicionar, lerRefeicoes, type Momento } from './refeicoes'

export type Registo = { descricao: string; aplicar: (dia: DayData, hora?: string) => DayData }

export const EXEMPLOS_REGISTO = '80,5 kg · 2 copos · 35 min 2 km · almoço arroz 500 · dormi 23:30 7:15 · entrada 9:00'

// Devolve o que gravar e o que repor para anular. Sem IA: o que não percebe não grava.
export function prepararRegisto(dia: DayData, texto: string, hora?: string): { descricao: string; patch: DayData; antes: DayData } | null {
  const r = interpretar(texto)
  if (!r) return null
  const patch = r.aplicar(dia, hora)
  return { descricao: r.descricao, patch, antes: Object.fromEntries(Object.keys(patch).map((k) => [k, dia[k] ?? ''])) }
}

const MOMENTOS_RAPIDOS: [RegExp, Momento, string][] = [
  [/^(pequeno[- ]almo[çc]o|pa)\b/i, 'breakfast', 'Pequeno-almoço'],
  [/^almo[çc]o\b/i, 'lunch', 'Almoço'],
  [/^jantar\b/i, 'dinner', 'Jantar'],
  [/^(lanche|lanches|snack)\b/i, 'snacks', 'Lanches'],
]

const num = (s: string) => Number(s.replace(',', '.'))
const hora = (s: string) => {
  const m = s.match(/^(\d{1,2})[:h](\d{2})?$/)
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return null
  return `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`
}

// Sem IA: só aceita formas conhecidas, por isso nunca grava o que não percebeu.
export function interpretar(texto: string): Registo | null {
  const t = texto.trim().replace(/\s+/g, ' ')
  if (!t) return null

  const peso = t.match(/^(?:peso:? ?)?(\d{2,3}(?:[.,]\d{1,2})?)(?: ?kg)?$/i)
  if (peso && (/kg$/i.test(t) || /^peso/i.test(t))) {
    const kg = num(peso[1])
    if (kg < 20 || kg > 400) return null
    return { descricao: `Peso: ${peso[1]} kg`, aplicar: (_d, h) => ({ weight: String(kg), ...(h ? { weightTime: h } : {}) }) }
  }

  const copos = t.match(/^\+?(\d{1,2}) ?(?:copos?|águas?|aguas?)$/i)
  if (copos) {
    const n = Number(copos[1])
    if (n < 1) return null
    return { descricao: `Água: mais ${n} ${n === 1 ? 'copo' : 'copos'}`, aplicar: (d) => ({ waterCount: Math.max(0, Number(d.waterCount) || 0) + n }) }
  }

  const treino = t.match(/^(?:passadeira:? ?)?(?:(\d+(?:[.,]\d+)?) ?min(?:utos)?[ ,]+(\d+(?:[.,]\d+)?) ?km|(\d+(?:[.,]\d+)?) ?km[ ,]+(\d+(?:[.,]\d+)?) ?min(?:utos)?)$/i)
  if (treino) {
    const min = num(treino[1] ?? treino[4])
    const km = num(treino[2] ?? treino[3])
    if (min <= 0 || min > 600 || km <= 0 || km > 100) return null
    return { descricao: `Passadeira: ${min} min, ${km} km`, aplicar: () => ({ treadmillTime: String(min), treadmillDistance: String(km) }) }
  }

  const sono = t.match(/^(?:dormi|sono):? (\S+)(?: (?:às|as|a|-)| )+(\S+)$/i)
  if (sono) {
    const deitar = hora(sono[1])
    const acordar = hora(sono[2])
    if (!deitar || !acordar) return null
    return { descricao: `Sono: das ${deitar} às ${acordar}`, aplicar: () => ({ bedtime: deitar, waketime: acordar }) }
  }

  const trabalho = t.match(/^(entrada|sa[íi]da):? (\S+)$/i)
  if (trabalho) {
    const h = hora(trabalho[2])
    if (!h) return null
    const entrada = /^e/i.test(trabalho[1])
    return { descricao: `${entrada ? 'Entrada' : 'Saída'} no trabalho: ${h}`, aplicar: () => (entrada ? { workStart: h } : { workEnd: h }) }
  }

  for (const [re, momento, nome] of MOMENTOS_RAPIDOS) {
    if (!re.test(t)) continue
    const resto = t.replace(re, '').replace(/^[:\s]+/, '')
    const m = resto.match(/^(.*?)(?: (\d{1,4}) ?(?:kcal)?)?$/i)
    const alimento = m?.[1].trim()
    if (!alimento) return null
    const kcal = m?.[2] ?? ''
    return {
      descricao: `${nome}: ${alimento}${kcal ? `, ${kcal} kcal` : ''}`,
      aplicar: (d, h) => ({ meals: adicionar(lerRefeicoes(d), momento, alimento, kcal, false, h) }),
    }
  }
  return null
}
