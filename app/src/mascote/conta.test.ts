import { describe, expect, it, vi } from 'vitest'
import type { KeyValue } from '../dados/dayStore'
import { armazemDaConta, guardarConfig, lerConfig, ligarConta, normalizar } from './mascote'

function memoria(inicial: Record<string, string> = {}): KeyValue & { dados: Record<string, string> } {
  const dados = { ...inicial }
  return { dados, getItem: (k) => dados[k] ?? null, setItem: (k, v) => { dados[k] = v } }
}

// temporizador manual, para não depender do relógio
function relogio() {
  let fn: (() => void) | null = null
  return {
    set: ((f: () => void) => { fn = f; return 1 }) as unknown as typeof setTimeout,
    clear: (() => { fn = null }) as unknown as typeof clearTimeout,
    disparar: () => fn?.(),
  }
}

describe('gato guardado na conta', () => {
  it('cada conta tem o seu gato; a primeira vez aproveita o deste computador', () => {
    const s = memoria({ 'dv2:mascote': JSON.stringify({ name: 'Antigo' }) })
    const a = armazemDaConta(s, 'a')
    expect(lerConfig(a).name).toBe('Antigo')
    guardarConfig(a, normalizar({ name: 'Da Ana' }))
    expect(lerConfig(armazemDaConta(s, 'a')).name).toBe('Da Ana')
    expect(lerConfig(armazemDaConta(s, 'b')).name).toBe('Antigo')
  })

  it('ao entrar, o gato da conta tem prioridade e não volta a ser enviado', () => {
    const s = armazemDaConta(memoria(), 'u1')
    const gravar = vi.fn(async (_cfg: unknown) => {})
    const r = relogio()
    const parar = ligarConta(s, { name: 'Da conta', hat: 'crown' }, gravar, 10, r)
    expect(lerConfig(s).name).toBe('Da conta')
    r.disparar()
    expect(gravar).not.toHaveBeenCalled()
    parar()
  })

  it('se a conta ainda não tem gato, envia o deste computador; depois envia cada mudança', () => {
    const s = armazemDaConta(memoria(), 'u2')
    guardarConfig(s, normalizar({ name: 'Local' }))
    const gravar = vi.fn(async (_cfg: unknown) => {})
    const r = relogio()
    const parar = ligarConta(s, undefined, gravar, 10, r)
    expect(gravar).toHaveBeenCalledTimes(1)
    guardarConfig(s, normalizar({ name: 'Mudado' }))
    r.disparar()
    expect(gravar).toHaveBeenCalledTimes(2)
    expect(gravar.mock.calls[1][0]).toMatchObject({ name: 'Mudado' })
    parar()
  })
})
