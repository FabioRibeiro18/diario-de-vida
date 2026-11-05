import type { KeyValue } from '../dados/dayStore'
import { supabase } from '../lib/supabase'

// O plano é criado na app antiga e guardado no perfil. Aqui é só leitura, com cópia para usar sem rede.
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
