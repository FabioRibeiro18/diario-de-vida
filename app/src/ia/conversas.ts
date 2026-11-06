import type { KeyValue } from '../dados/dayStore'
import { PROMPT_CHAT, carregarChat, type MensagemChat } from './ia'

export type Conversa = { id: string; titulo: string; mensagens: MensagemChat[]; at: number }

const MAX_CONVERSAS = 50
const MAX_MENSAGENS = 200

function chave(uid: string) {
  return `dv2:${uid}:conversas`
}

export function tituloDe(mensagens: MensagemChat[]): string {
  const primeira = mensagens.find((m) => m.role === 'user')?.text.replace(/\s+/g, ' ').trim() ?? ''
  if (!primeira) return 'Conversa'
  return primeira.length > 40 ? `${primeira.slice(0, 40)}…` : primeira
}

function valida(c: unknown): c is Conversa {
  const v = c as Partial<Conversa> | null
  return !!v && typeof v.id === 'string' && typeof v.titulo === 'string' && Array.isArray(v.mensagens)
}

// Na primeira vez, a conversa única que já existia passa a ser a primeira da lista.
export function lerConversas(storage: KeyValue, uid: string): Conversa[] {
  try {
    const guardado = storage.getItem(chave(uid))
    if (guardado !== null) {
      const v = JSON.parse(guardado)
      return Array.isArray(v) ? v.filter(valida) : []
    }
  } catch {
    return []
  }
  const antiga = carregarChat(storage, uid)
  if (!antiga.length) return []
  return [{ id: 'conversa-antiga', titulo: tituloDe(antiga), mensagens: antiga, at: antiga[antiga.length - 1].at }]
}

export function guardarConversas(storage: KeyValue, uid: string, conversas: Conversa[]): void {
  const limitadas = conversas.slice(0, MAX_CONVERSAS).map((c) => ({ ...c, mensagens: c.mensagens.slice(-MAX_MENSAGENS) }))
  try {
    storage.setItem(chave(uid), JSON.stringify(limitadas))
  } catch {
    // as conversas continuam visíveis até fechar a app
  }
}

export function lerNomeIa(storage: KeyValue, uid: string): string {
  try {
    return storage.getItem(`dv2:${uid}:nome-ia`) ?? ''
  } catch {
    return ''
  }
}

export function guardarNomeIa(storage: KeyValue, uid: string, nome: string): void {
  try {
    storage.setItem(`dv2:${uid}:nome-ia`, nome.trim())
  } catch {
    // o nome fica até fechar a app
  }
}

export function promptComNome(nome: string): string {
  const limpo = nome.trim()
  return limpo ? `${PROMPT_CHAT} Chamas-te ${limpo}.` : PROMPT_CHAT
}

export function novaMensagem(role: MensagemChat['role'], text: string, error = false): MensagemChat {
  return { role, text, at: Date.now(), ...(error ? { error: true } : {}) }
}

export function conversaCom(id: string, titulo: string | undefined, mensagens: MensagemChat[]): Conversa {
  return { id, titulo: titulo || tituloDe(mensagens), mensagens, at: Date.now() }
}
