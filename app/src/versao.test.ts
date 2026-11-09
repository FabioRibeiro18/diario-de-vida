import { describe, expect, it } from 'vitest'
import { textoVersao } from './versao'

describe('versão na Conta', () => {
  it('mostra a data e a hora em que a app foi gerada', () => {
    const t = textoVersao('2026-11-09T22:09:00')
    expect(t).toMatch(/^Versão de 9/)
    expect(t).toContain('2026')
    expect(t).toContain('22:09')
  })

  it('sem data (testes, desenvolvimento) não rebenta', () => {
    expect(textoVersao(null)).toBe('Versão de desenvolvimento')
    expect(textoVersao('lixo')).toBe('Versão de desenvolvimento')
  })
})
