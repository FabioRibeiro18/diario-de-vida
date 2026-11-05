import { describe, expect, it } from 'vitest'
import { calcularImc, classificarSono, faltaParaObjetivo, horasDeSono, lerPeso, paraNumero, ultimosPesos, validarPeso } from './pesoSono'

const VAZIO = { peso: '', hora: '', altura: '', objetivo: '', prazo: '' }
const CAMPOS = { peso: '', altura: '', objetivo: '', prazo: '' }

describe('peso', () => {
  it('aceita vírgula e rejeita valores inválidos', () => {
    expect(paraNumero('82,5')).toBe(82.5)
    expect(paraNumero('abc')).toBeNull()
    expect(paraNumero(0)).toBeNull()
  })

  it('calcula o IMC com as categorias da app antiga', () => {
    expect(calcularImc('70', '175')).toMatchObject({ categoria: 'Peso normal' })
    expect(calcularImc('70', '175')?.valor).toBeCloseTo(22.86, 2)
    expect(calcularImc('100', '175')?.categoria).toBe('Obesidade')
    expect(calcularImc('', '175')).toBeNull()
  })

  it('herda altura e objetivo do registo mais recente', () => {
    const r = lerPeso({ weight: '80' }, [
      { data: '2026-11-04', dados: { height: '', weightGoal: '75' } },
      { data: '2026-11-03', dados: { height: '175', weightGoal: '70' } },
    ])
    expect(r).toMatchObject({ peso: '80', altura: '175', objetivo: '75' })
  })

  it('prefere o valor do próprio dia', () => {
    expect(lerPeso({ height: '180' }, [{ data: 'x', dados: { height: '175' } }]).altura).toBe('180')
  })

  it('indica a distância ao objetivo', () => {
    expect(faltaParaObjetivo('80.5', '75')).toBe('Faltam 5,5 kg para o objetivo')
    expect(faltaParaObjetivo('70', '75')).toBe('5 kg abaixo do objetivo')
    expect(faltaParaObjetivo('75', '75')).toBe('Objetivo atingido')
    expect(faltaParaObjetivo('', '75')).toBeNull()
  })

  it('lista os últimos pesos e ignora dias sem peso', () => {
    const h = [
      { data: 'a', dados: { weight: '80' } },
      { data: 'b', dados: {} },
      { data: 'c', dados: { weight: 'x' } },
      { data: 'd', dados: { weight: '81' } },
      { data: 'e', dados: { weight: '82' } },
    ]
    expect(ultimosPesos(h, 2)).toEqual([{ data: 'a', peso: 80 }, { data: 'd', peso: 81 }])
  })
})

describe('validarPeso', () => {
  it('rejeita valores fora dos limites', () => {
    expect(validarPeso({ ...CAMPOS, peso: '10' }, VAZIO, '08:00')).toHaveProperty('erro')
    expect(validarPeso({ ...CAMPOS, peso: 'abc' }, VAZIO, '08:00')).toHaveProperty('erro')
    expect(validarPeso({ ...CAMPOS, altura: '300' }, VAZIO, '08:00')).toHaveProperty('erro')
    expect(validarPeso({ ...CAMPOS, objetivo: '500' }, VAZIO, '08:00')).toHaveProperty('erro')
  })

  it('grava só o que mudou e normaliza a vírgula', () => {
    const atual = { ...VAZIO, altura: '175' }
    expect(validarPeso({ ...CAMPOS, peso: '80,5', altura: '175' }, atual, '08:00')).toEqual({
      patch: { weight: '80.5', weightTime: '08:00' },
    })
  })

  it('não muda a hora de um registo existente', () => {
    const atual = { ...VAZIO, peso: '80', hora: '07:30' }
    expect(validarPeso({ ...CAMPOS, peso: '81' }, atual, '20:00')).toEqual({ patch: { weight: '81', weightTime: '07:30' } })
  })

  it('apagar o peso limpa também a hora', () => {
    const atual = { ...VAZIO, peso: '80', hora: '07:30' }
    expect(validarPeso(CAMPOS, atual, '20:00')).toEqual({ patch: { weight: '', weightTime: '' } })
  })

  it('não grava nada se nada mudou', () => {
    expect(validarPeso(CAMPOS, VAZIO, '08:00')).toEqual({ patch: {} })
  })
})

describe('sono', () => {
  it('calcula as horas, atravessando a meia-noite', () => {
    expect(horasDeSono('23:30', '07:00')).toBe(7.5)
    expect(horasDeSono('01:00', '08:00')).toBe(7)
  })

  it('devolve null sem dados válidos', () => {
    expect(horasDeSono('', '07:00')).toBeNull()
    expect(horasDeSono('lixo', '07:00')).toBeNull()
  })

  it('classifica como a app antiga', () => {
    expect(classificarSono(4.9)).toBe('Muito pouco')
    expect(classificarSono(6)).toBe('Abaixo do ideal')
    expect(classificarSono(7)).toBe('Sono ideal')
    expect(classificarSono(9)).toBe('Sono ideal')
    expect(classificarSono(9.5)).toBe('Muito sono')
  })
})
