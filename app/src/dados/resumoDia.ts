import type { DayData } from './dayStore'

const REFEICOES: Record<string, string> = {
  breakfast: 'Pequeno-almoço',
  lunch: 'Almoço',
  dinner: 'Jantar',
  snacks: 'Lanches',
}

export type Refeicao = { momento: string; nome: string; kcal: number }
export type Exercicio = { nome: string; minutos: number | null }

export type ResumoDia = {
  copos: number
  metaCopos: number
  kcal: number
  refeicoes: Refeicao[]
  exercicios: Exercicio[]
  peso: string
  deitar: string
  acordar: string
  entrada: string
  saida: string
  diario: string
}

function numero(v: unknown): number {
  const n = Number.parseFloat(String(v))
  return Number.isFinite(n) ? n : 0
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function lista(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []
}

// Os registos antigos e os backups importados podem ter valores em falta ou inválidos.
export function resumirDia(d: DayData): ResumoDia {
  const meals = d.meals && typeof d.meals === 'object' ? (d.meals as Record<string, unknown>) : {}
  const refeicoes = Object.entries(REFEICOES).flatMap(([chave, momento]) =>
    lista(meals[chave]).map((m) => ({ momento, nome: texto(m.name), kcal: numero(m.cal) })),
  )
  return {
    copos: Math.max(0, numero(d.waterCount)),
    metaCopos: numero(d.waterGoal) || 8,
    kcal: refeicoes.reduce((s, m) => s + m.kcal, 0),
    refeicoes,
    exercicios: lista(d.exercises).map((e) => ({ nome: texto(e.name), minutos: numero(e.duration) || null })),
    peso: texto(d.weight),
    deitar: texto(d.bedtime),
    acordar: texto(d.waketime),
    entrada: texto(d.workStart),
    saida: texto(d.workEnd),
    diario: texto(d.journalEntry),
  }
}

export function dataLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function somarDias(data: string, dias: number): string {
  const [a, m, d] = data.split('-').map(Number)
  return dataLocal(new Date(a, m - 1, d + dias))
}

export function formatarData(data: string): string {
  const [a, m, d] = data.split('-').map(Number)
  return new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(a, m - 1, d))
}
