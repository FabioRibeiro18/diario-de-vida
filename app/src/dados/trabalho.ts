import type { DayData } from './dayStore'
import type { DiaDatado } from './pesoSono'

// Mesmas regras da app antiga, para o saldo ser igual nas duas.
export const BANCO_INICIO = '2026-03-04'
const JORNADA_MIN = 480
const ALMOCO_PADRAO_MIN = 60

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

// Folga gasta um dia inteiro do banco de horas; férias não mexem no banco.
export type Ausencia = 'folga' | 'ferias'
export const AUSENCIAS: { valor: Ausencia; nome: string }[] = [
  { valor: 'folga', nome: 'Folga (−8h no banco)' },
  { valor: 'ferias', nome: 'Férias' },
]

export function lerAusencia(d: DayData): Ausencia | null {
  return d.workOff === 'folga' || d.workOff === 'ferias' ? d.workOff : null
}

export type DiaTrabalho = { trabalhado: number; saldo: number; invalido: boolean; etiqueta: string; ausencia?: Ausencia }

export function calcularDia(d: DayData): DiaTrabalho | null {
  const ausencia = lerAusencia(d)
  if (ausencia === 'folga') return { trabalhado: 0, saldo: -JORNADA_MIN, invalido: false, etiqueta: 'Folga', ausencia }
  if (ausencia === 'ferias') return { trabalhado: 0, saldo: 0, invalido: false, etiqueta: 'Férias', ausencia }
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
    if (!dia || dia.invalido || dia.ausencia === 'ferias') continue
    totalMin += dia.saldo
    contagem += 1
  }
  return { totalMin, dias: contagem }
}

export type LinhaTrabalho = {
  data: string
  entrada: string
  saida: string
  almoco: number
  dia: DiaTrabalho | null
}

// Dias de um mês (AAAA-MM) com entrada ou saída registada, do mais recente para o mais antigo.
export function diasDoMes(dias: DiaDatado[], mes: string) {
  const linhas: LinhaTrabalho[] = []
  let trabalhado = 0
  let saldo = 0
  let contados = 0
  let folgas = 0
  let ferias = 0
  for (const { data, dados } of dias) {
    if (!data.startsWith(`${mes}-`)) continue
    const entrada = typeof dados.workStart === 'string' ? dados.workStart : ''
    const saida = typeof dados.workEnd === 'string' ? dados.workEnd : ''
    const dia = calcularDia(dados)
    if (!entrada && !saida && !dia?.ausencia) continue
    if (dia?.ausencia === 'folga') folgas += 1
    else if (dia?.ausencia === 'ferias') ferias += 1
    if (dia && !dia.invalido && data >= BANCO_INICIO) {
      trabalhado += dia.trabalhado
      saldo += dia.saldo
      if (!dia.ausencia) contados += 1
    }
    linhas.push({ data, entrada, saida, almoco: minutosDeAlmoco(dados), dia })
  }
  linhas.sort((a, b) => b.data.localeCompare(a.data))
  return { linhas, trabalhado, saldo, contados, folgas, ferias }
}

// Dias de férias marcados num ano (AAAA).
export function feriasNoAno(dias: DiaDatado[], ano: string): number {
  return dias.filter((d) => d.data.startsWith(`${ano}-`) && lerAusencia(d.dados) === 'ferias').length
}

// Dias úteis (segunda a sexta) entre duas datas AAAA-MM-DD, inclusive.
export function diasUteis(de: string, ate: string): string[] {
  const lista: string[] = []
  const d = new Date(`${de}T12:00`)
  const fim = new Date(`${ate}T12:00`)
  while (d <= fim && lista.length < 366) {
    const dia = d.getDay()
    if (dia !== 0 && dia !== 6) lista.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    d.setDate(d.getDate() + 1)
  }
  return lista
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
