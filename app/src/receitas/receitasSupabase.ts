import { supabase } from '../lib/supabase'
import type { Receita, ReceitasApi } from './receitas'

function falhou(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

// O RLS só devolve as receitas próprias e as de quem está na mesma casa.
export const receitasSupabase: ReceitasApi = {
  async listar() {
    const { data, error } = await supabase.from('receitas').select('*').order('criado_em', { ascending: false }).limit(2000)
    falhou(error)
    return (data ?? []) as Receita[]
  },
  async criar(campos) {
    const { data, error } = await supabase.from('receitas').insert(campos).select().single()
    falhou(error)
    return data as Receita
  },
  async alterar(id, campos) {
    const { data, error } = await supabase.from('receitas').update(campos).eq('id', id).select().single()
    falhou(error)
    return data as Receita
  },
  async apagar(id) {
    const { error } = await supabase.from('receitas').delete().eq('id', id)
    falhou(error)
  },
}
