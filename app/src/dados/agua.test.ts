import { describe, expect, it } from 'vitest'
import { proximoCopo } from './agua'

const as = (h: number, m = 0) => new Date(2026, 10, 23, h, m)

describe('proximoCopo', () => {
  it('diz quanto falta quando estás à frente do ritmo', () => {
    // 5 de 15 copos, ritmo das 9h às 19h: em dia até às 12:20
    expect(proximoCopo(5, 15, as(10, 40))).toBe('Próximo copo daqui a 1 h 40 min (12:20)')
    expect(proximoCopo(5, 15, as(12))).toBe('Próximo copo daqui a 20 min (12:20)')
  })

  it('acaba o ritmo às 19h', () => {
    expect(proximoCopo(14, 15, as(18))).toBe('Próximo copo daqui a 20 min (18:20)')
  })

  it('pede já quando estás atrasado', () => {
    expect(proximoCopo(5, 15, as(15))).toBe('Próximo copo: agora')
    expect(proximoCopo(0, 15, as(9))).toBe('Próximo copo: agora')
  })

  it('para quando a meta está cumprida', () => {
    expect(proximoCopo(15, 15, as(20))).toBe('Meta de água cumprida')
  })
})
