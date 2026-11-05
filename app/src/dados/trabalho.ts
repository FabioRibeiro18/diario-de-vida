import type { DayData } from './dayStore'
import type { DiaDatado } from './pesoSono'

// Mesmas regras da app antiga, para o saldo ser igual nas duas.
export const BANCO_INICIO = '2026-03-04'
const JORNADA_MIN = 480
const ALMOCO_PADRAO_MIN = 60

export const HUMORES_TRABALHO = [
  '😫 Muito stressante',
  '😕 Difícil mas gerível',
  '😐 Normal',
  '😊 Produtivo e positivo',
  '🚀 Excelente, fluí muito',
]

export function paraMinutos(t: unknown): number | null {
  if (typeof t !== 'string' || !t.includes(':')) return null
  const partes = t.split(':').map(Number)
  if (partes.length !== 2 || partes.some(Number.isNaN)) return null
  return partes[0] * 60 + partes[1]
}

export function minutosDeAlmoco(d: DayData): number {
  const inicio = paraMinutos(d.lunchStart)
  const fim = paraMinutos(d.lunchEnd)
  return inicio !== null && fim !== null ? Math.max(0, fim - inicio) : ALMOCO_PADRAO_MIN
}

export function saidaIdeal(d: DayData): string | null {
  const entrada = paraMinutos(d.workStart)
  if (entrada === null) return null
  const total = entrada + JORNADA_MIN + minutosDeAlmoco(d)
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export type DiaTrabalho = { trabalhado: number; saldo: number; invalido: boolean; etiqueta: string }

export function calcularDia(d: DayData): DiaTrabalho | null {
  const entrada = paraMinutos(d.workStart)
  const saida = paraMinutos(d.workEnd)
  if (entrada === null || saida === null) return null
  const liquido = saida - entrada - minutosDeAlmoco(d)
  const trabalhado = Math.max(0, liquido)
  const etiqueta = trabalhado > 540 ? 'Dia muito longo' : trabalhado >= 480 ? 'Dentro do horário' : trabalhado > 0 ? 'Dia curto' : ''
  return { trabalhado, saldo: liquido - JORNADA_MIN, invalido: liquido < 0, etiqueta }
}

export function bancoDeHoras(dias: DiaDatado[]): { totalMin: number; dias: number } {
  let totalMin = 0
  let contagem = 0
  for (const { data, dados } of dias) {
    if (data < BANCO_INICIO) continue
    const dia = calcularDia(dados)
    if (!dia || dia.invalido) continue
    totalMin += dia.saldo
    contagem += 1
  }
  return { totalMin, dias: contagem }
}

export function formatarHoras(min: number): string {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`
}

export function formatarSaldo(min: number): string {
  const abs = Math.abs(min)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `${min < 0 ? '-' : '+'}${h}h${m ? `${m}m` : ''}`
}

// ── Exercício ──

const ICONES: Record<string, string> = {
  correr: '🏃',
  caminhada: '🚶',
  ciclismo: '🚴',
  natação: '🏊',
  yoga: '🧘',
  musculação: '💪',
  alongamento: '🤸',
}

export const INTENSIDADES = ['Leve', 'Moderado', 'Intenso']

export function novoExercicio(nome: string, minutos: string, intensidade: string): Record<string, unknown> | null {
  const limpo = nome.trim()
  if (!limpo) return null
  const icon = Object.entries(ICONES).find(([k]) => limpo.toLowerCase().includes(k))?.[1] ?? '🏃'
  return { name: limpo, duration: Math.max(0, Number.parseInt(minutos, 10) || 0), intensity: intensidade, icon }
}
