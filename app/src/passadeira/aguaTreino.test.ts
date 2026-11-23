import { describe, expect, it } from 'vitest'
import type { DayData } from '../dados/dayStore'
import { TREINO_VAZIO, gravarDia } from './passadeira'

function lojaFalsa(inicial: DayData) {
  let dia: DayData = { ...inicial }
  return {
    getDay: () => dia,
    update: (_d: string, p: DayData) => { dia = { ...dia, ...p } },
    add: (_d: string, campo: string, delta: number) => { dia = { ...dia, [campo]: Math.max(0, Number(dia[campo] ?? 0) + delta) } },
    copos: () => dia.waterCount,
  }
}

describe('água do treino', () => {
  it('registar um treino soma meio litro', () => {
    const s = lojaFalsa({ waterCount: 4 })
    gravarDia(s, 'd', { treadmillTime: '30', treadmillDistance: '3' })
    expect(s.copos()).toBe(6.5)
  })

  it('corrigir um treino que já existia não volta a somar', () => {
    const s = lojaFalsa({ waterCount: 6.5, treadmillTime: '30', treadmillDistance: '3' })
    gravarDia(s, 'd', { treadmillTime: '35', treadmillDistance: '3.5' })
    expect(s.copos()).toBe(6.5)
  })

  it('apagar o treino tira o meio litro', () => {
    const s = lojaFalsa({ waterCount: 6.5, treadmillTime: '30', treadmillDistance: '3' })
    gravarDia(s, 'd', TREINO_VAZIO)
    expect(s.copos()).toBe(4)
  })

  it('outros registos não mexem na água', () => {
    const s = lojaFalsa({ waterCount: 4 })
    gravarDia(s, 'd', { weight: '80' })
    expect(s.copos()).toBe(4)
  })
})
