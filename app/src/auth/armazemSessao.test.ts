import { describe, expect, it, vi } from 'vitest'
import { criarArmazemSessao, type CofreSessao } from './armazemSessao'

function cofreEmMemoria(): CofreSessao & { m: Map<string, string> } {
  const m = new Map<string, string>()
  return {
    m,
    ler: async (k) => m.get(k) ?? null,
    guardar: async (k, v) => void m.set(k, v),
    apagar: async (k) => void m.delete(k),
  }
}

function antigoEmMemoria(inicial: Record<string, string> = {}) {
  const m = new Map(Object.entries(inicial))
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe('armazém da sessão', () => {
  it('guarda no cofre e lê de lá', async () => {
    const cofre = cofreEmMemoria()
    const antigo = antigoEmMemoria()
    const a = criarArmazemSessao(cofre, antigo)
    await a.setItem('sb-token', 'sessao')
    expect(cofre.m.get('sb-token')).toBe('sessao')
    expect(antigo.m.size).toBe(0)
    expect(await a.getItem('sb-token')).toBe('sessao')
  })

  it('passa para o cofre a sessão que estava no WebView e apaga a cópia antiga', async () => {
    const cofre = cofreEmMemoria()
    const antigo = antigoEmMemoria({ 'sb-token': 'antiga' })
    const a = criarArmazemSessao(cofre, antigo)
    expect(await a.getItem('sb-token')).toBe('antiga')
    expect(cofre.m.get('sb-token')).toBe('antiga')
    expect(antigo.m.has('sb-token')).toBe(false)
  })

  it('a sessão do cofre ganha a uma cópia antiga que tenha ficado', async () => {
    const cofre = cofreEmMemoria()
    cofre.m.set('sb-token', 'nova')
    const a = criarArmazemSessao(cofre, antigoEmMemoria({ 'sb-token': 'velha' }))
    expect(await a.getItem('sb-token')).toBe('nova')
  })

  it('se o cofre falhar, não perde a sessão', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const falha = async () => { throw new Error('sem cofre') }
    const antigo = antigoEmMemoria()
    const a = criarArmazemSessao({ ler: falha, guardar: falha, apagar: falha }, antigo)
    await a.setItem('sb-token', 'sessao')
    expect(await a.getItem('sb-token')).toBe('sessao')
    await a.removeItem('sb-token')
    expect(antigo.m.has('sb-token')).toBe(false)
  })

  it('terminar sessão apaga do cofre e do WebView', async () => {
    const cofre = cofreEmMemoria()
    cofre.m.set('sb-token', 'x')
    const antigo = antigoEmMemoria({ 'sb-token': 'y' })
    await criarArmazemSessao(cofre, antigo).removeItem('sb-token')
    expect(cofre.m.size).toBe(0)
    expect(antigo.m.size).toBe(0)
  })
})
