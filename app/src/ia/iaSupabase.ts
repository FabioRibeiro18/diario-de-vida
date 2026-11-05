import { supabase } from '../lib/supabase'
import { mensagemErroIa, type PedirIa } from './ia'

export const pedirIaSupabase: PedirIa = async (pedido) => {
  let resposta
  try {
    resposta = await supabase.functions.invoke('ai-proxy', { body: pedido })
  } catch {
    throw new Error(mensagemErroIa(0, ''))
  }
  const { data, error } = resposta
  if (error) {
    const contexto = (error as { context?: Response }).context
    let mensagem = ''
    try {
      mensagem = ((await contexto?.json()) as { error?: string } | undefined)?.error ?? ''
    } catch {
      // resposta sem JSON: fica a mensagem genérica
    }
    throw new Error(mensagemErroIa(contexto?.status ?? 0, mensagem))
  }
  const texto = (data as { text?: unknown } | null)?.text
  if (typeof texto !== 'string' || !texto.trim()) throw new Error('A IA devolveu uma resposta vazia. Tenta de novo.')
  return texto
}
