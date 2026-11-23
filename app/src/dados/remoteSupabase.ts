import { supabase } from '../lib/supabase'
import type { DayData, RemoteDays } from './dayStore'

export const remoteSupabase: RemoteDays = {
  async fetchRange(from, to) {
    const { data, error } = await supabase
      .from('diario_registos')
      .select('data, dados, versao')
      .gte('data', from)
      .lte('data', to)
      // também é chamada antes de cada envio de copos: sem limite, um pedido pendurado prendia a fila
      .abortSignal(AbortSignal.timeout(20_000))
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => ({ date: String(r.data), dados: (r.dados ?? {}) as DayData, versao: r.versao as number }))
  },

  async mergeDay(date, patch, baseVersao) {
    // Um pedido pendurado (rede a mudar, PC a acordar) não pode prender a fila para sempre
    const { data, error } = await supabase
      .rpc('merge_dia', { p_data: date, p_patch: patch, p_base_versao: baseVersao })
      .abortSignal(AbortSignal.timeout(20_000))
    if (error) throw new Error(error.message)
    const r = data as { versao: number; dados: DayData }
    return { versao: r.versao, dados: r.dados }
  },
}
