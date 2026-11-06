import type { KeyValue } from '../dados/dayStore'
import { supabase } from '../lib/supabase'

// O plano fica guardado no perfil, com cópia para usar sem rede.
export async function carregarPlano(uid: string, storage: KeyValue): Promise<string | null> {
  const chave = `dv2:${uid}:plano`
  const { data, error } = await supabase.from('diario_perfil').select('config').eq('user_id', uid).maybeSingle()
  if (error) {
    try {
      return storage.getItem(chave)
    } catch {
      return null
    }
  }
  const plano = (data?.config as { treadmillPlan?: { text?: unknown } } | null)?.treadmillPlan
  const texto = typeof plano?.text === 'string' && plano.text.trim() ? plano.text : null
  try {
    storage.setItem(chave, texto ?? '')
  } catch {
    // sem cópia local, o plano continua visível enquanto houver rede
  }
  return texto
}

export async function gravarPlano(uid: string, storage: KeyValue, texto: string): Promise<void> {
  const { error } = await supabase.rpc('merge_config', { p_patch: { treadmillPlan: { text: texto, at: Date.now() } } })
  if (error) throw new Error(error.message)
  try {
    storage.setItem(`dv2:${uid}:plano`, texto)
  } catch {
    // a cópia local atualiza-se na próxima leitura
  }
}
