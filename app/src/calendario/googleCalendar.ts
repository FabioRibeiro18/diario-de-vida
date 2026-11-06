import type { Evento } from './calendario'

// Só a parte nativa da app fala com o Google e guarda as credenciais.
export type ApiGoogle = {
  estado(): Promise<boolean>
  ligar(clientId: string, clientSecret: string): Promise<void>
  desligar(): Promise<void>
  eventos(de: string, ate: string): Promise<string>
  criar(titulo: string, inicio: string, fim: string, detalhes: string): Promise<string>
  apagar(id: string): Promise<void>
}

type ItemGoogle = { id?: unknown; status?: unknown; summary?: unknown; description?: unknown; start?: { dateTime?: unknown; date?: unknown }; end?: { dateTime?: unknown; date?: unknown } }

// O Google devolve a hora já na zona pedida (Lisboa): a data e a hora são lidas tal como vêm
export function lerEventosGoogle(texto: string): Evento[] {
  let itens: ItemGoogle[]
  try {
    const v = JSON.parse(texto) as { items?: unknown }
    itens = Array.isArray(v.items) ? (v.items as ItemGoogle[]) : []
  } catch {
    return []
  }
  const eventos: Evento[] = []
  for (const i of itens) {
    if (typeof i?.id !== 'string' || i.status === 'cancelled') continue
    const titulo = typeof i.summary === 'string' && i.summary.trim() ? i.summary.trim() : '(Sem título)'
    const detalhes = typeof i.description === 'string' ? i.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) : ''
    const ini = i.start?.dateTime
    const fim = i.end?.dateTime
    if (typeof ini === 'string' && typeof fim === 'string' && ini.length >= 16 && fim.length >= 16) {
      eventos.push({ tipo: 'google', id: i.id, data: ini.slice(0, 10), inicio: ini.slice(11, 16), dataFim: fim.slice(0, 10), fim: fim.slice(11, 16), titulo, detalhes })
    } else if (typeof i.start?.date === 'string' && typeof i.end?.date === 'string') {
      eventos.push({ tipo: 'google', id: i.id, data: i.start.date, inicio: '', dataFim: i.end.date, fim: '', titulo, detalhes })
    }
  }
  return eventos
}

const chave = (e: Pick<Evento, 'titulo' | 'data' | 'inicio'>) => `${e.titulo.trim().toLowerCase()}|${e.data}|${e.inicio}`

export const assinaturas = (eventos: Evento[]) => new Set(eventos.map(chave))
export const jaNoGoogle = (e: Evento, noGoogle: Set<string>) => noGoogle.has(chave(e))

export function juntarEventos(locais: Evento[], google: Evento[]): Evento[] {
  return [...locais, ...google].sort((a, b) => `${a.data}${a.inicio}`.localeCompare(`${b.data}${b.inicio}`))
}
