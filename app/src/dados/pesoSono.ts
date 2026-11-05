import type { DayData } from './dayStore'

export type DiaDatado = { data: string; dados: DayData }

const NUM = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 })

function texto(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
}

export function paraNumero(v: unknown): number | null {
  const n = Number.parseFloat(texto(v).replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : null
}

export function formatarNumero(n: number): string {
  return NUM.format(n)
}

// ── Peso ──

export type DadosPeso = { peso: string; hora: string; altura: string; objetivo: string; prazo: string }

// A altura e o objetivo guardam-se por dia: se faltarem hoje, usa-se o registo mais recente.
export function lerPeso(dia: DayData, historicoRecenteAntes: DiaDatado[]): DadosPeso {
  const herdar = (campo: string) =>
    texto(dia[campo]) || historicoRecenteAntes.map((h) => texto(h.dados[campo])).find(Boolean) || ''
  return {
    peso: texto(dia.weight),
    hora: texto(dia.weightTime),
    altura: herdar('height'),
    objetivo: herdar('weightGoal'),
    prazo: herdar('weightDeadline'),
  }
}

export function calcularImc(peso: unknown, altura: unknown): { valor: number; categoria: string } | null {
  const p = paraNumero(peso)
  const a = paraNumero(altura)
  if (!p || !a) return null
  const valor = p / (a / 100) ** 2
  const categoria = valor < 18.5 ? 'Abaixo do peso' : valor < 25 ? 'Peso normal' : valor < 30 ? 'Excesso de peso' : 'Obesidade'
  return { valor, categoria }
}

export function faltaParaObjetivo(peso: unknown, objetivo: unknown): string | null {
  const p = paraNumero(peso)
  const o = paraNumero(objetivo)
  if (!p || !o) return null
  const dif = Math.round((p - o) * 10) / 10
  if (dif === 0) return 'Objetivo atingido'
  return dif > 0 ? `Faltam ${formatarNumero(dif)} kg para o objetivo` : `${formatarNumero(-dif)} kg abaixo do objetivo`
}

export function ultimosPesos(historico: DiaDatado[], limite = 7): { data: string; peso: number }[] {
  const out: { data: string; peso: number }[] = []
  for (const h of historico) {
    const peso = paraNumero(h.dados.weight)
    if (peso) out.push({ data: h.data, peso })
    if (out.length === limite) break
  }
  return out
}

const LIMITES: Record<'peso' | 'altura' | 'objetivo', [number, number, string]> = {
  peso: [20, 400, 'O peso deve estar entre 20 e 400 kg.'],
  altura: [50, 250, 'A altura deve estar entre 50 e 250 cm.'],
  objetivo: [30, 300, 'O objetivo deve estar entre 30 e 300 kg.'],
}

function normalizar(v: string): string {
  return v.trim().replace(',', '.')
}

// Devolve só os campos que mudaram, no formato da app antiga (texto).
export function validarPeso(novo: Omit<DadosPeso, 'hora'>, atual: DadosPeso, horaAgora: string): { erro: string } | { patch: DayData } {
  for (const campo of ['peso', 'altura', 'objetivo'] as const) {
    const v = normalizar(novo[campo])
    if (!v) continue
    const [min, max, msg] = LIMITES[campo]
    const n = Number(v)
    if (!Number.isFinite(n) || n < min || n > max) return { erro: msg }
  }
  const patch: DayData = {}
  const peso = normalizar(novo.peso)
  if (peso !== normalizar(atual.peso)) {
    patch.weight = peso
    patch.weightTime = peso ? atual.hora || horaAgora : ''
  }
  const altura = normalizar(novo.altura)
  if (altura !== normalizar(atual.altura)) patch.height = altura
  const objetivo = normalizar(novo.objetivo)
  if (objetivo !== normalizar(atual.objetivo)) patch.weightGoal = objetivo
  if (novo.prazo !== atual.prazo) patch.weightDeadline = novo.prazo
  return { patch }
}

// ── Sono ──

export function horasDeSono(deitar: unknown, acordar: unknown): number | null {
  const min = (v: unknown) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(texto(v))
    return m ? Number(m[1]) * 60 + Number(m[2]) : null
  }
  const b = min(deitar)
  const w = min(acordar)
  if (b === null || w === null) return null
  return ((w < b ? w + 1440 : w) - b) / 60
}

export function classificarSono(h: number): string {
  if (h < 5) return 'Muito pouco'
  if (h < 7) return 'Abaixo do ideal'
  if (h <= 9) return 'Sono ideal'
  return 'Muito sono'
}
