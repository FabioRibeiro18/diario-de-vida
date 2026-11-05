import type { KeyValue } from '../dados/dayStore'
import { resumirDia } from '../dados/resumoDia'
import { horasDeSono } from '../dados/pesoSono'
import type { DayData } from '../dados/dayStore'

export type PedidoIa = { systemPrompt: string; userPrompt: string; maxTokens: number; purpose: string }
export type PedirIa = (pedido: PedidoIa) => Promise<string>

export function mensagemErroIa(status: number, mensagem: string): string {
  if (status === 401) return 'Sessão expirada. Entra novamente para usar a IA.'
  if (status === 403) return 'Esta app ainda não está autorizada a usar a IA.'
  if (status === 429) return 'Limite diário de IA atingido. Tenta novamente amanhã.'
  if (status >= 500) return 'IA temporariamente indisponível. Tenta novamente dentro de instantes.'
  if (status === 0) return 'Sem ligação à IA. Verifica a internet e tenta de novo.'
  return mensagem || 'Não foi possível contactar a IA. Tenta de novo.'
}

// ── Calorias ──

const PROMPT_CALORIAS =
  'Nutricionista. Responde APENAS em JSON sem markdown nem texto extra: {"calorias":0,"calorias_alto":0,"proteina":0,"carbo":0,"gordura":0}. "calorias" = estimativa média, "calorias_alto" = estimativa conservadora pelo valor mais alto possível. Para a quantidade descrita ou porção normal se não indicada.'

export type Estimativa = { kcal: number; proteina: number; carbo: number; gordura: number }

export function extrairJson(texto: string): unknown {
  const tentativas = [
    texto.trim(),
    texto.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim(),
    texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1),
  ]
  for (const t of tentativas) {
    try {
      return JSON.parse(t)
    } catch {
      // tenta a forma seguinte
    }
  }
  throw new Error('A IA devolveu uma resposta que não foi possível ler. Tenta de novo.')
}

function numero(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0
}

const CACHE_CALORIAS = 'dv2:kcal-cache'

function lerCache(storage: KeyValue): Record<string, Estimativa> {
  try {
    const v = JSON.parse(storage.getItem(CACHE_CALORIAS) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export async function calcularCalorias(nome: string, pedir: PedirIa, storage: KeyValue): Promise<Estimativa> {
  const chave = nome.trim().toLowerCase()
  const cache = lerCache(storage)
  if (cache[chave]) return cache[chave]

  const texto = await pedir({ systemPrompt: PROMPT_CALORIAS, userPrompt: `Alimento: ${nome.trim()}`, maxTokens: 200, purpose: 'calorias' })
  const r = extrairJson(texto) as Record<string, unknown>
  const kcal = Math.round(numero(r?.calorias_alto) || numero(r?.calorias))
  if (!kcal) throw new Error('A IA não conseguiu estimar as calorias. Escreve-as à mão.')
  const estimativa = { kcal, proteina: numero(r.proteina), carbo: numero(r.carbo), gordura: numero(r.gordura) }
  try {
    storage.setItem(CACHE_CALORIAS, JSON.stringify({ ...cache, [chave]: estimativa }))
  } catch {
    // sem cache, a estimativa continua válida
  }
  return estimativa
}

// ── Chat ──

export const PROMPT_CHAT =
  'És o assistente do Diário de Vida, uma app pessoal de saúde e rotina em português de Portugal. Escreve sempre em português de Portugal, nunca em português do Brasil. Responde de forma clara, calorosa e prática. Podes falar de qualquer tema. Quando for útil, usa o contexto do dia fornecido, mas não inventes dados. Em temas médicos, dá informação geral e recomenda ajuda profissional quando necessário. Usa parágrafos curtos e listas apenas quando ajudarem.'

export type MensagemChat = { role: 'user' | 'assistant'; text: string; error?: boolean; at: number }

const MAX_GUARDADAS = 40
const MAX_ENVIADAS = 12

function chaveChat(uid: string) {
  return `dv2:${uid}:chat`
}

export function carregarChat(storage: KeyValue, uid: string): MensagemChat[] {
  try {
    const v = JSON.parse(storage.getItem(chaveChat(uid)) ?? '[]')
    if (!Array.isArray(v)) return []
    return v.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string').slice(-MAX_GUARDADAS)
  } catch {
    return []
  }
}

export function guardarChat(storage: KeyValue, uid: string, mensagens: MensagemChat[]): void {
  try {
    storage.setItem(chaveChat(uid), JSON.stringify(mensagens.slice(-MAX_GUARDADAS)))
  } catch {
    // a conversa continua visível até fechar a app
  }
}

// Só água, peso, sono e calorias de hoje. Notas e diário não são enviados.
export function contextoDoDia(dia: DayData): string {
  const r = resumirDia(dia)
  const partes = [`água: ${r.copos}/${r.metaCopos} copos`]
  if (r.peso) partes.push(`peso: ${r.peso} kg`)
  const sono = horasDeSono(r.deitar, r.acordar)
  if (sono) partes.push(`sono: ${sono.toFixed(1)}h`)
  if (r.kcal > 0) partes.push(`calorias registadas: ${r.kcal} kcal`)
  return `Contexto de hoje (usa só se for relevante): ${partes.join('; ')}.`
}

export function montarPromptChat(mensagens: MensagemChat[], contexto: string): string {
  const historico = mensagens
    .filter((m) => !m.error)
    .slice(-MAX_ENVIADAS)
    .map((m) => `${m.role === 'user' ? 'Utilizador' : 'Assistente'}: ${m.text}`)
    .join('\n\n')
  return `${contexto}\n\nConversa até agora:\n${historico}\n\nResponde à última mensagem do utilizador.`
}
