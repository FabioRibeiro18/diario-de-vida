import { describe, expect, it } from 'vitest'
import { coposDesenho, litros, ritmoAgua } from './agua'

const as = (h: number, m = 0) => new Date(2026, 10, 23, h, m)

describe('água', () => {
  it('mostra litros com vírgula', () => {
    expect(litros(5)).toBe('1 L')
    expect(litros(2.5)).toBe('0,5 L')
  })

  it('compara com o ritmo das 9h às 22h', () => {
    expect(ritmoAgua(5, 15, as(10)).estado).toBe('frente')
    expect(ritmoAgua(5, 15, as(13, 20)).estado).toBe('ritmo')
    expect(ritmoAgua(5, 15, as(18)).estado).toBe('atras')
    expect(ritmoAgua(5, 15, as(18)).texto).toBe('Atrás do ritmo (−1,1 L)')
    expect(ritmoAgua(15, 15, as(12)).estado).toBe('cumprida')
  })

  it('desenha copos cheios, meios e vazios', () => {
    expect(coposDesenho(2.5, 4)).toEqual(['cheio', 'cheio', 'meio', 'vazio'])
    expect(coposDesenho(5, 3)).toHaveLength(5)
  })
})
