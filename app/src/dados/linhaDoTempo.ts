import type { DayData } from './dayStore'
import { classificarSono, formatarNumero, horasDeSono, paraNumero } from './pesoSono'
import { MOMENTOS, itensDe, kcalDe, lerRefeicoes, nomeDe } from './refeicoes'
import { calcularDia } from './trabalho'

export type EventoDia = { id: string; hora: string | null; titulo: string; detalhe: string }

function hora(v: unknown): string | null {
  return typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5, '0') : null
}

// O dia por ordem. O que não tem hora (registos antigos, por exemplo) fica no fim.
export function eventosDoDia(d: DayData): EventoDia[] {
  const lista: EventoDia[] = []

  const acordar = hora(d.waketime)
  if (acordar) {
    const h = horasDeSono(d.bedtime, d.waketime)
    lista.push({ id: 'acordar', hora: acordar, titulo: 'Acordaste', detalhe: h ? `${formatarNumero(h)} h de sono · ${classificarSono(h)}` : '' })
  }

  const peso = paraNumero(d.weight)
  if (peso) lista.push({ id: 'peso', hora: hora(d.weightTime), titulo: `Pesagem: ${formatarNumero(peso)} kg`, detalhe: '' })

  for (const m of MOMENTOS) {
    itensDe(lerRefeicoes(d), m.id).forEach((item, i) => {
      if (!nomeDe(item)) return
      lista.push({ id: `${m.id}-${i}`, hora: hora(item.hora), titulo: nomeDe(item), detalhe: `${m.nome} · ${kcalDe(item)} kcal` })
    })
  }

  const entrada = hora(d.workStart)
  if (entrada) lista.push({ id: 'entrada', hora: entrada, titulo: 'Entrada no trabalho', detalhe: '' })
  const pausa = hora(d.lunchStart)
  if (pausa) lista.push({ id: 'pausa', hora: pausa, titulo: 'Pausa de almoço', detalhe: '' })
  const saida = hora(d.workEnd)
  if (saida) {
    const dia = calcularDia(d)
    lista.push({ id: 'saida', hora: saida, titulo: 'Saída do trabalho', detalhe: dia && !dia.invalido ? `${Math.floor(dia.trabalhado / 60)}h${String(dia.trabalhado % 60).padStart(2, '0')} trabalhadas` : '' })
  }

  const km = paraNumero(d.treadmillDistance)
  const min = paraNumero(d.treadmillTime)
  if (km || min) {
    lista.push({ id: 'passadeira', hora: null, titulo: 'Passadeira', detalhe: [min ? `${formatarNumero(min)} min` : '', km ? `${formatarNumero(km)} km` : ''].filter(Boolean).join(' · ') })
  }

  if (Array.isArray(d.exercises)) {
    d.exercises.forEach((e: { name?: unknown; duration?: unknown } | null, i: number) => {
      if (!e || typeof e.name !== 'string' || !e.name) return
      const m = paraNumero(e.duration)
      lista.push({ id: `exercicio-${i}`, hora: null, titulo: e.name, detalhe: m ? `Exercício · ${formatarNumero(m)} min` : 'Exercício' })
    })
  }

  if (typeof d.journalEntry === 'string' && d.journalEntry.trim()) {
    lista.push({ id: 'diario', hora: null, titulo: 'Escreveste no diário', detalhe: '' })
  }

  const comHora = lista.filter((e) => e.hora).sort((a, b) => (a.hora as string).localeCompare(b.hora as string))
  return [...comHora, ...lista.filter((e) => !e.hora)]
}
