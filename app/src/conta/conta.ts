import type { DayData } from '../dados/dayStore'
import { paraNumero, type DiaDatado } from '../dados/pesoSono'

export type Perfil = { altura: number | null; pesoObjetivo: number | null; metaKcal?: number | null }

export function lerPerfil(config: unknown): Perfil {
  const p = (config as { perfil?: { altura?: unknown; pesoObjetivo?: unknown; metaKcal?: unknown } } | null)?.perfil
  return { altura: paraNumero(p?.altura), pesoObjetivo: paraNumero(p?.pesoObjetivo), metaKcal: paraNumero(p?.metaKcal) }
}

type Campos = { altura: string; peso: string; objetivo: string; metaKcal?: string }

export function validarPerfil(c: Campos): string | null {
  const dentro = (v: string, min: number, max: number) => {
    if (!v.trim()) return true
    const n = Number(v.replace(',', '.'))
    return Number.isFinite(n) && n >= min && n <= max
  }
  const errados = [
    !dentro(c.altura, 100, 250) && 'altura (100 a 250 cm)',
    !dentro(c.peso, 30, 300) && 'peso atual (30 a 300 kg)',
    !dentro(c.objetivo, 30, 300) && 'peso objetivo (30 a 300 kg)',
    !dentro(c.metaKcal ?? '', 800, 6000) && 'meta de calorias (800 a 6000 kcal)',
  ].filter(Boolean)
  return errados.length ? `Verifica: ${errados.join(', ')}.` : null
}

function normalizar(v: string): string {
  return v.trim().replace(',', '.')
}

// Como na app antiga: o perfil fica na conta e também se reflete no registo de hoje.
export function patchDeHoje(c: Campos, hoje: DayData, pesoAtual: string, horaAgora: string): DayData {
  const patch: DayData = {}
  const peso = normalizar(c.peso)
  if (peso && peso !== normalizar(pesoAtual)) {
    patch.weight = peso
    patch.weightTime = typeof hoje.weightTime === 'string' && hoje.weightTime ? hoje.weightTime : horaAgora
  }
  const altura = normalizar(c.altura)
  if (altura !== String(hoje.height ?? '')) patch.height = altura
  const objetivo = normalizar(c.objetivo)
  if (objetivo !== String(hoje.weightGoal ?? '')) patch.weightGoal = objetivo
  return patch
}

export function pesoMaisRecente(dias: DiaDatado[]): { data: string; peso: number } | null {
  for (let i = dias.length - 1; i >= 0; i -= 1) {
    const peso = paraNumero(dias[i].dados.weight)
    if (peso) return { data: dias[i].data, peso }
  }
  return null
}

export function pesoInicial(dias: DiaDatado[]): number | null {
  for (const d of dias) {
    const peso = paraNumero(d.dados.weight)
    if (peso) return peso
  }
  return null
}

// De 0 a 1: quanto do caminho entre o primeiro peso e o objetivo já foi feito.
export function progresso(inicial: number, atual: number, objetivo: number): number {
  if (inicial === objetivo) return 1
  return Math.max(0, Math.min(1, (inicial - atual) / (inicial - objetivo)))
}

export function validarPalavraPasse(nova: string, repetir: string): string | null {
  if (nova.length < 6) return 'A palavra-passe deve ter pelo menos 6 caracteres.'
  if (nova !== repetir) return 'As palavras-passe não coincidem.'
  return null
}

// Mesmo formato da exportação da app antiga, para poder ser importado lá.
export function gerarExportacao(dias: DiaDatado[], config: unknown, agora: Date): string {
  return JSON.stringify(
    { version: 2, exportedAt: agora.toISOString(), days: Object.fromEntries(dias.map((d) => [d.data, d.dados])), config: config ?? {} },
    null,
    2,
  )
}
