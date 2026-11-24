import { describe, expect, it } from 'vitest'
import { dataLocal, resumirDia, somarDias } from './resumoDia'

describe('resumirDia', () => {
  it('soma as calorias de todas as refeições, mesmo em texto', () => {
    const r = resumirDia({
      meals: { breakfast: [{ name: 'Aveia', cal: '300' }], lunch: [{ name: 'Arroz', cal: 500 }], dinner: [], snacks: [] },
    })
    expect(r.kcal).toBe(800)
    expect(r.refeicoes[0]).toEqual({ momento: 'Pequeno-almoço', nome: 'Aveia', kcal: 300 })
  })

  it('nunca devolve NaN com valores inválidos', () => {
    const r = resumirDia({
      waterCount: 'x',
      meals: { breakfast: [{ name: 'A', cal: '<b>1' }, null, 'lixo'], lunch: 'lixo' },
      exercises: [{ name: 'Correr', duration: '<i>5</i>' }, 3],
    })
    expect(r.copos).toBe(0)
    expect(r.kcal).toBe(0)
    expect(r.refeicoes).toHaveLength(1)
    expect(r.exercicios).toEqual([{ nome: 'Correr', minutos: null }])
  })

  it('a meta é de 15 copos (3 L), no mínimo', () => {
    expect(resumirDia({}).metaCopos).toBe(15)
    expect(resumirDia({ waterGoal: 8 }).metaCopos).toBe(15)
    expect(resumirDia({ waterGoal: 20 }).metaCopos).toBe(20)
  })

  it('aguenta um dia vazio', () => {
    expect(resumirDia({})).toMatchObject({ copos: 0, kcal: 0, refeicoes: [], exercicios: [], peso: '' })
  })
})

describe('datas', () => {
  it('usa a data local, não a UTC', () => {
    expect(dataLocal(new Date(2026, 10, 5, 23, 59))).toBe('2026-11-05')
  })

  it('muda de mês e de ano', () => {
    expect(somarDias('2026-10-31', 1)).toBe('2026-11-01')
    expect(somarDias('2027-01-01', -1)).toBe('2026-12-31')
  })
})
