import { supabase } from '../lib/supabase'
import type { NotaTema, Tema, TemasApi } from './temas'

function falhou(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

// O RLS só devolve os temas próprios e os partilhados dentro da mesma casa.
export const temasSupabase: TemasApi = {
  async listar() {
    const [t, n] = await Promise.all([
      supabase.from('temas').select('*'),
      supabase.from('temas_notas').select('*').order('data', { ascending: false }).limit(2000),
    ])
    falhou(t.error)
    falhou(n.error)
    return { temas: (t.data ?? []) as Tema[], notas: (n.data ?? []) as NotaTema[] }
  },
  async criar(novo) {
    const { data, error } = await supabase.from('temas').insert(novo).select().single()
    falhou(error)
    return data as Tema
  },
  async alterar(id, patch) {
    const { data, error } = await supabase.from('temas').update(patch).eq('id', id).select().single()
    falhou(error)
    return data as Tema
  },
  async apagar(id) {
    const { error } = await supabase.from('temas').delete().eq('id', id)
    falhou(error)
  },
  async registarNota(temaId, data, texto) {
    const r = await supabase.from('temas_notas').insert({ tema_id: temaId, data, texto }).select().single()
    falhou(r.error)
    return r.data as NotaTema
  },
}
