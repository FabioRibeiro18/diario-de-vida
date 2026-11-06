import type { Evento } from './calendario'

// Avisos antes de cada evento. Treinos e pesagens já têm os lembretes da Conta, por isso ficam de fora.

export const OPCOES_AVISO = [
  { minutos: 0, nome: 'Sem aviso' },
  { minutos: 10, nome: '10 minutos antes' },
  { minutos: 30, nome: '30 minutos antes' },
  { minutos: 60, nome: '1 hora antes' },
  { minutos: 120, nome: '2 horas antes' },
  { minutos: 1440, nome: '1 dia antes' },
]
export const AVISO_PADRAO = 30

type Armazem = { getItem(k: string): string | null; setItem(k: string, v: string): void }

export function lerMinutosAviso(s: Armazem, uid: string): number {
  try {
    const n = Number(s.getItem(`dv2:${uid}:aviso-eventos`))
    const guardado = s.getItem(`dv2:${uid}:aviso-eventos`)
    return guardado !== null && OPCOES_AVISO.some((o) => o.minutos === n) ? n : AVISO_PADRAO
  } catch {
    return AVISO_PADRAO
  }
}

export function guardarMinutosAviso(s: Armazem, uid: string, minutos: number): void {
  try { s.setItem(`dv2:${uid}:aviso-eventos`, String(minutos)) } catch { /* fica o valor anterior */ }
}

export type AvisoEvento = { id: string; titulo: string; corpo: string }

const momento = (data: string, hora: string) => {
  const [a, m, d] = data.split('-').map(Number)
  const [h, mi] = hora.split(':').map(Number)
  return new Date(a, m - 1, d, h, mi)
}

// O id inclui a hora: um evento mudado para outra hora volta a avisar
export const idDoAviso = (e: Evento) => `${e.id ?? e.titulo}|${e.data}|${e.inicio}`

export function avisosDevidos(eventos: Evento[], agora: Date, minutos: number, enviados: string[]): AvisoEvento[] {
  if (minutos <= 0) return []
  const lista: AvisoEvento[] = []
  for (const e of eventos) {
    if (e.tipo !== 'pessoal' && e.tipo !== 'google') continue
    const id = idDoAviso(e)
    if (enviados.includes(id)) continue
    if (!e.inicio) {
      // dia inteiro: um aviso de manhã, nesse dia
      const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`
      if (e.data === hoje && agora.getHours() >= 9) lista.push({ id, titulo: e.titulo, corpo: 'Hoje, durante o dia.' })
      continue
    }
    const inicio = momento(e.data, e.inicio)
    const falta = (inicio.getTime() - agora.getTime()) / 60000
    // com o computador desligado na hora certa, avisa ao voltar, se ainda não tiver começado
    if (falta < 0 || falta > minutos) continue
    const texto = falta < 1 ? 'A começar agora' : falta < 60 ? `Daqui a ${Math.round(falta)} min` : `Daqui a ${Math.round(falta / 6) / 10} h`.replace('.', ',')
    lista.push({ id, titulo: e.titulo, corpo: `${texto}, às ${e.inicio}.` })
  }
  return lista
}

// Guarda só os últimos, para a lista não crescer para sempre
export function lerAvisados(s: Armazem, uid: string): string[] {
  try {
    const v = JSON.parse(s.getItem(`dv2:${uid}:avisos-enviados`) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function guardarAvisados(s: Armazem, uid: string, ids: string[]): void {
  try { s.setItem(`dv2:${uid}:avisos-enviados`, JSON.stringify(ids.slice(-200))) } catch { /* no pior caso, repete um aviso */ }
}

// ── Grelha do mês ──

export type DiaGrelha = { data: string; doMes: boolean }

const texto = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Semanas de segunda a domingo, sempre completas
export function diasDoMes(ano: number, mes: number): DiaGrelha[] {
  const primeiro = new Date(ano, mes, 1)
  const recuo = (primeiro.getDay() + 6) % 7
  const ultimo = new Date(ano, mes + 1, 0).getDate()
  const total = Math.ceil((recuo + ultimo) / 7) * 7
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(ano, mes, 1 - recuo + i)
    return { data: texto(d), doMes: d.getMonth() === mes }
  })
}
