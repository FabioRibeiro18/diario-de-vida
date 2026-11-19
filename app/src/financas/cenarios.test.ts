import { describe, expect, it } from 'vitest'
import { retornosRealistas } from './cenarios'

describe('retornosRealistas', () => {
  it('limita uma média histórica alta a 2/6/9', () => {
    expect(retornosRealistas(24.3)).toEqual([2, 6, 9])
    expect(retornosRealistas(null)).toEqual([2, 6, 9])
  })
  it('mantém uma média mais baixa do que 6%', () => {
    expect(retornosRealistas(4.25)).toEqual([0.3, 4.3, 7.3])
  })
})
