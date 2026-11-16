import { supabase } from '../lib/supabase'
import { receitasSupabase } from '../receitas/receitasSupabase'
import { paraReceita, type Dica, type NutricionistaApi } from './nutricionista'

function falhou(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

// O RLS só devolve as dicas próprias e as de quem está na mesma casa.
export const nutricionistaSupabase: NutricionistaApi = {
  async listar() {
    const { data, error } = await supabase.from('nutricionista_dicas').select('*').order('ordem').limit(500)
    falhou(error)
    return (data ?? []) as Dica[]
  },
  async adicionarReceita(dica) {
    const receita = await receitasSupabase.criar(paraReceita(dica))
    const { data, error } = await supabase.from('nutricionista_dicas').update({ receita_id: receita.id }).eq('id', dica.id).select().single()
    if (error) {
      // sem a marca, a receita ficaria duplicada no próximo clique: desfaz
      await receitasSupabase.apagar(receita.id).catch(() => undefined)
      throw new Error(error.message)
    }
    return data as Dica
  },
  async lerRotina(dia) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase.from('nutricionista_rotina').select('feitos').eq('user_id', user.id).eq('dia', dia).maybeSingle()
    falhou(error)
    return (data?.feitos ?? []) as string[]
  },
  async guardarRotina(dia, feitos) {
    const { error } = await supabase.from('nutricionista_rotina').upsert({ dia, feitos, atualizado_em: new Date().toISOString() }, { onConflict: 'user_id,dia' })
    falhou(error)
  },
}
