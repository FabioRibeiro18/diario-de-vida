import type { DayData } from './dayStore'

// Mesma escala e formato da app antiga (moodCheckin), para os registos antigos continuarem a contar.
export const HUMORES = [
  { valor: 1, nome: 'Muito mal', icone: '😣' },
  { valor: 2, nome: 'Mal', icone: '🙁' },
  { valor: 3, nome: 'Assim-assim', icone: '😐' },
  { valor: 4, nome: 'Bem', icone: '🙂' },
  { valor: 5, nome: 'Muito bem', icone: '😄' },
] as const

export function lerHumor(d: DayData): number | null {
  const m = d.moodCheckin as { mood?: unknown } | null | undefined
  const n = Number(m && typeof m === 'object' ? m.mood : NaN)
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null
}

// Carregar outra vez no mesmo humor retira o registo.
export function patchHumor(d: DayData, valor: number, agora: Date): DayData {
  const anterior = d.moodCheckin && typeof d.moodCheckin === 'object' ? d.moodCheckin as Record<string, unknown> : {}
  if (lerHumor(d) === valor) return { moodCheckin: null }
  return { moodCheckin: { trigger: '', note: '', ...anterior, mood: valor, at: agora.toISOString() } }
}
