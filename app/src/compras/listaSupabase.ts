import { supabase } from '../lib/supabase'
import type { RemoteLista } from './lista'

// Guarda em diario_perfil.config.shopping. O merge_config não mexe nas outras chaves.
export function remoteLista(uid: string): RemoteLista {
  return {
    async ler() {
      const { data, error } = await supabase.from('diario_perfil').select('config').eq('user_id', uid).maybeSingle()
      if (error) throw new Error(error.message)
      return (data?.config as { shopping?: unknown } | null)?.shopping ?? null
    },
    async gravar(lista) {
      const { error } = await supabase.rpc('merge_config', { p_patch: { shopping: lista } })
      if (error) throw new Error(error.message)
    },
  }
}
