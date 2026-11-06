import { supabase } from '../lib/supabase'
import type { RemoteFinancas } from './sincroFinancas'

export const remoteFinancas: RemoteFinancas = {
  async ler() {
    const { data, error } = await supabase.rpc('ler_financas_casa')
    if (error) throw new Error(error.message)
    const linha = (data as { cifrado: string | null; versao: number }[] | null)?.[0]
    return linha ?? null
  },
  async gravar(cifrado, versao) {
    const { data, error } = await supabase.rpc('gravar_financas_casa', { p_cifrado: cifrado, p_versao: versao })
    if (error) throw new Error(error.message)
    return data as number | null
  },
}
