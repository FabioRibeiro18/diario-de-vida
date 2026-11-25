import { describe, expect, it } from 'vitest'
import type { DayData } from '../dados/dayStore'
import { TREINO_VAZIO, gravarDia } from './passadeira'

function lojaFalsa(inicial: DayData) {
  let dia: DayData = { ...inicial }
  return {
    update: (_d: string, p: DayData) => { dia = { ...dia, ...p } },
    copos: () => dia.waterCount,
  }
}

describe('água do treino', () => {
  it('registar um treino não soma água', () => {
    const s = lojaFalsa({ waterCount: 4 })
    gravarDia(s, 'd', { treadmillTime: '30', treadmillDistance: '3' })
    expect(s.copos()).toBe(4)
  })

  it('apagar o treino não tira água', () => {
    const s = lojaFalsa({ waterCount: 6.5, treadmillTime: '30', treadmillDistance: '3' })
    gravarDia(s, 'd', TREINO_VAZIO)
    expect(s.copos()).toBe(6.5)
  })
})
