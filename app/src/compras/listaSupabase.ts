import { supabase } from '../lib/supabase'
import { ConflitoGravacao, type Lista, type RemoteLista } from './lista'

export type EstadoPartilha = { disponivel: boolean; emCasa: boolean; membros: number }
export type ApiPartilha = {
  estado(): Promise<EstadoPartilha>
  criar(dados: Lista): Promise<void>
  convite(): Promise<string>
  entrar(codigo: string): Promise<boolean>
  sair(): Promise<void>
}

// A função ainda não existe na base de dados: a app continua só com a lista própria
const semFuncao = (e: { code?: string } | null) => e?.code === 'PGRST202'

type LinhaCasa = { dados: unknown; versao: number; membros: number }

async function lerCasa(): Promise<{ disponivel: boolean; linha: LinhaCasa | null }> {
  const { data, error } = await supabase.rpc('ler_casa')
  if (semFuncao(error)) return { disponivel: false, linha: null }
  if (error) throw new Error(error.message)
  return { disponivel: true, linha: (data as LinhaCasa[] | null)?.[0] ?? null }
}

// Sem partilha guarda em diario_perfil.config.shopping; com partilha, na casa, com controlo de versão.
export function remoteLista(uid: string): RemoteLista {
  let versao: number | null = null
  return {
    async ler() {
      const { linha } = await lerCasa()
      if (linha) {
        versao = linha.versao
        return linha.dados
      }
      versao = null
      const { data, error } = await supabase.from('diario_perfil').select('config').eq('user_id', uid).maybeSingle()
      if (error) throw new Error(error.message)
      return (data?.config as { shopping?: unknown } | null)?.shopping ?? null
    },
    async gravar(lista) {
      if (versao !== null) {
        const { data, error } = await supabase.rpc('gravar_casa', { p_dados: lista, p_versao: versao })
        if (error) throw new Error(error.message)
        if (data === null) throw new ConflitoGravacao()
        versao = data as number
        return
      }
      const { error } = await supabase.rpc('merge_config', { p_patch: { shopping: lista } })
      if (error) throw new Error(error.message)
    },
  }
}

export const apiPartilha: ApiPartilha = {
  async estado() {
    const { disponivel, linha } = await lerCasa()
    return { disponivel, emCasa: !!linha, membros: linha?.membros ?? 0 }
  },
  async criar(dados) {
    const { error } = await supabase.rpc('criar_casa', { p_dados: dados })
    if (error) throw new Error(error.message)
  },
  async convite() {
    const { data, error } = await supabase.rpc('criar_convite_casa')
    if (error) throw new Error(error.message)
    return data as string
  },
  async entrar(codigo) {
    const { data, error } = await supabase.rpc('entrar_casa', { p_codigo: codigo })
    if (error) throw new Error(error.message)
    return data === true
  },
  async sair() {
    const { error } = await supabase.rpc('sair_casa')
    if (error) throw new Error(error.message)
  },
}
