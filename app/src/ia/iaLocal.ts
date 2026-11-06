import type { KeyValue } from '../dados/dayStore'
import type { PedidoIa, PedirIa } from './ia'

// A parte nativa do programa é que fala com o Ollama (ver src-tauri/src/ollama.rs).
export type TransporteOllama = {
  modelos(): Promise<string>
  chat(corpo: string): Promise<string>
}

export type ModoIa = 'local' | 'local+online'

const CHAVE_MODO = 'dv2:ia-modo'
const CHAVE_MODELO = 'dv2:ia-modelo'

export function lerModo(storage: KeyValue): ModoIa {
  try {
    return storage.getItem(CHAVE_MODO) === 'local+online' ? 'local+online' : 'local'
  } catch {
    return 'local'
  }
}

export function guardarModo(storage: KeyValue, modo: ModoIa): void {
  storage.setItem(CHAVE_MODO, modo)
}

export function lerModelo(storage: KeyValue): string | null {
  try {
    return storage.getItem(CHAVE_MODELO)
  } catch {
    return null
  }
}

export function guardarModelo(storage: KeyValue, modelo: string): void {
  storage.setItem(CHAVE_MODELO, modelo)
}

export async function listarModelos(t: TransporteOllama): Promise<string[]> {
  const v = JSON.parse(await t.modelos()) as { models?: { name?: unknown }[] }
  return (v.models ?? []).map((m) => m.name).filter((n): n is string => typeof n === 'string')
}

export function escolherModelo(disponiveis: string[], preferido: string | null): string | null {
  if (preferido && disponiveis.includes(preferido)) return preferido
  return disponiveis[0] ?? null
}

const SO_JSON = new Set(['calorias', 'categorias'])

export function criarIaLocal(t: TransporteOllama, storage: KeyValue): PedirIa {
  return async (p: PedidoIa) => {
    const modelo = escolherModelo(await listarModelos(t), lerModelo(storage))
    if (!modelo) throw new Error('O Ollama não tem nenhum modelo instalado.')
    const corpo = {
      model: modelo,
      stream: false,
      messages: [
        { role: 'system', content: p.systemPrompt },
        { role: 'user', content: p.userPrompt },
      ],
      options: { num_predict: p.maxTokens },
      ...(SO_JSON.has(p.purpose) ? { format: 'json' } : {}),
    }
    const resposta = JSON.parse(await t.chat(JSON.stringify(corpo))) as { message?: { content?: unknown } }
    const texto = resposta.message?.content
    if (typeof texto !== 'string' || !texto.trim()) throw new Error('O modelo local devolveu uma resposta vazia. Tenta de novo.')
    return texto
  }
}

// Nunca envia nada para fora sem o modo «local+online» escolhido pela pessoa.
export function criarPedirIa(local: PedirIa, online: PedirIa, modo: () => ModoIa): PedirIa {
  return async (p) => {
    try {
      return await local(p)
    } catch (e) {
      if (modo() === 'local+online') return online(p)
      console.error('IA local:', e)
      throw new Error('A IA local não está a responder. Abre o Ollama ou escolhe outra opção em Conta.', { cause: e })
    }
  }
}
