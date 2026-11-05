import type { DayData } from '../dados/dayStore'
import { paraNumero } from '../dados/pesoSono'
import { descricaoSessao, lerPlano } from '../passadeira/passadeira'

// Mesmo formato de config.reminders da app antiga.
export type Prefs = {
  enabled: boolean
  manha: string
  almoco: string
  noite: string
  pesoSemana: { enabled: boolean; dia: number; hora: string }
  treino: { enabled: boolean; hora: string }
}

export const PREFS_PADRAO: Prefs = {
  enabled: false,
  manha: '',
  almoco: '',
  noite: '',
  pesoSemana: { enabled: true, dia: 0, hora: '09:00' },
  treino: { enabled: true, hora: '18:00' },
}

function hora(v: unknown, reserva: string): string {
  return typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : reserva
}

export function lerPrefs(config: unknown): Prefs {
  const r = (config as { reminders?: Record<string, unknown> } | null)?.reminders
  if (!r || typeof r !== 'object') return PREFS_PADRAO
  const peso = (r.pesoSemana ?? {}) as Record<string, unknown>
  const treino = (r.treino ?? {}) as Record<string, unknown>
  const dia = Number(peso.dia)
  return {
    enabled: r.enabled === true,
    manha: hora(r.manha, ''),
    almoco: hora(r.almoco, ''),
    noite: hora(r.noite, ''),
    pesoSemana: { enabled: peso.enabled !== false, dia: dia >= 0 && dia <= 6 ? dia : 0, hora: hora(peso.hora, '09:00') },
    treino: { enabled: treino.enabled !== false, hora: hora(treino.hora, '18:00') },
  }
}

export type Lembrete = { id: string; titulo: string; corpo: string }

// Margem para o computador que acordou ou para a verificação que atrasou.
const JANELA_MIN = 6

function dentroDaJanela(alvo: string, agora: Date): boolean {
  if (!alvo) return false
  const [h, m] = alvo.split(':').map(Number)
  const delta = agora.getHours() * 60 + agora.getMinutes() - (h * 60 + m)
  return delta >= 0 && delta < JANELA_MIN
}

export function lembretesDevidos(prefs: Prefs, agora: Date, hoje: string, dia: DayData, plano: string | null, enviados: string[]): Lembrete[] {
  if (!prefs.enabled) return []
  const lista: Lembrete[] = []
  if (dentroDaJanela(prefs.manha, agora)) lista.push({ id: 'manha', titulo: 'Bom dia', corpo: 'Um registo pequeno chega para começar o dia.' })
  if (dentroDaJanela(prefs.almoco, agora)) lista.push({ id: 'almoco', titulo: 'Hora de almoço', corpo: 'Se te apetecer, anota o que comeste.' })
  if (dentroDaJanela(prefs.noite, agora)) lista.push({ id: 'noite', titulo: 'Boa noite', corpo: 'Como foi o dia? Um registo chega.' })
  if (prefs.pesoSemana.enabled && agora.getDay() === prefs.pesoSemana.dia && dentroDaJanela(prefs.pesoSemana.hora, agora)) {
    lista.push({ id: 'peso', titulo: 'Pesagem semanal', corpo: 'Hoje é dia de pesagem. Regista o teu peso.' })
  }
  if (prefs.treino.enabled && dentroDaJanela(prefs.treino.hora, agora)) {
    const fez = (paraNumero(dia.treadmillTime) ?? 0) > 0 || (paraNumero(dia.treadmillDistance) ?? 0) > 0
    const sessao = plano ? lerPlano(plano, hoje).find((s) => s.data === hoje && !s.descanso) : undefined
    if (sessao && !fez) lista.push({ id: 'treino', titulo: 'Treino de hoje', corpo: `${descricaoSessao(sessao)}. Se não der, fica para amanhã.` })
  }
  return lista.filter((l) => !enviados.includes(l.id))
}

type Armazem = { getItem(k: string): string | null; setItem(k: string, v: string): void }

export function lerEnviados(storage: Armazem, uid: string, hoje: string): string[] {
  try {
    const v = JSON.parse(storage.getItem(`dv2:${uid}:lembretes`) ?? 'null') as { data?: string; ids?: string[] } | null
    return v?.data === hoje && Array.isArray(v.ids) ? v.ids : []
  } catch {
    return []
  }
}

export function guardarEnviados(storage: Armazem, uid: string, hoje: string, ids: string[]): void {
  try {
    storage.setItem(`dv2:${uid}:lembretes`, JSON.stringify({ data: hoje, ids }))
  } catch {
    // no pior caso, o lembrete repete-se dentro da mesma janela
  }
}
