import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { procurarNoTauri, useAtualizacao, type VersaoNova } from './atualizacoes'

describe('atualizações da app', () => {
  it('ao abrir, instala logo a versão nova', async () => {
    const instalar = vi.fn(async () => {})
    renderHook(() => useAtualizacao(async () => ({ versao: '26.1111.2100', instalar })))
    await waitFor(() => expect(instalar).toHaveBeenCalledTimes(1))
  })

  it('sem versão nova ou sem internet, não mostra nada', async () => {
    const semNada = renderHook(() => useAtualizacao(async () => null))
    const semNet = renderHook(() => useAtualizacao(async () => { throw new Error('offline') }))
    await act(async () => {})
    expect(semNada.result.current.estado).toEqual({ fase: 'nada' })
    expect(semNet.result.current.estado).toEqual({ fase: 'nada' })
  })

  it('depois de aberta, só avisa; instala quando se carrega', async () => {
    vi.useFakeTimers()
    const instalar = vi.fn(async () => {})
    let chamadas = 0
    const procurar = async (): Promise<VersaoNova | null> => (++chamadas === 1 ? null : { versao: '2', instalar })
    const { result } = renderHook(() => useAtualizacao(procurar, 1000))
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(result.current.estado).toEqual({ fase: 'pronta', versao: '2' })
    expect(instalar).not.toHaveBeenCalled()
    await act(async () => { await result.current.instalarAgora() })
    expect(instalar).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('mostra o erro se a instalação falhar', async () => {
    const { result } = renderHook(() => useAtualizacao(async () => ({ versao: '2', instalar: async () => { throw new Error('assinatura inválida') } })))
    await waitFor(() => expect(result.current.estado).toEqual({ fase: 'erro', mensagem: 'assinatura inválida' }))
  })

  it('fora da app não procura nada', () => {
    expect(procurarNoTauri(async () => 't', 'k')).toBeNull()
  })
})
