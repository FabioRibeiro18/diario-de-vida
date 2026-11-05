import { describe, expect, it } from 'vitest'
import { bancoDeHoras, calcularDia, formatarHoras, formatarSaldo, minutosDeAlmoco, novoExercicio, paraMinutos, saidaIdeal } from './trabalho'

describe('dia de trabalho', () => {
  it('usa 60 min de almoço sem horas de almoço completas', () => {
    expect(minutosDeAlmoco({})).toBe(60)
    expect(minutosDeAlmoco({ lunchStart: '12:00' })).toBe(60)
    expect(minutosDeAlmoco({ lunchStart: '12:00', lunchEnd: '12:30' })).toBe(30)
    expect(minutosDeAlmoco({ lunchStart: '13:00', lunchEnd: '12:00' })).toBe(0)
  })

  it('calcula as horas e o saldo', () => {
    expect(calcularDia({ workStart: '09:00', workEnd: '18:00' })).toMatchObject({ trabalhado: 480, saldo: 0, etiqueta: 'Dentro do horário' })
    expect(calcularDia({ workStart: '09:00', workEnd: '19:30' })).toMatchObject({ trabalhado: 570, saldo: 90, etiqueta: 'Dia muito longo' })
    expect(calcularDia({ workStart: '09:00', workEnd: '17:00', lunchStart: '12:00', lunchEnd: '12:30' })).toMatchObject({ trabalhado: 450, saldo: -30, etiqueta: 'Dia curto' })
  })

  it('devolve null sem entrada ou saída', () => {
    expect(calcularDia({ workStart: '09:00' })).toBeNull()
    expect(calcularDia({ workStart: '', workEnd: '' })).toBeNull()
    expect(calcularDia({ workStart: 'x', workEnd: '18:00' })).toBeNull()
  })

  it('assinala saída antes da entrada', () => {
    expect(calcularDia({ workStart: '18:00', workEnd: '09:00' })).toMatchObject({ trabalhado: 0, invalido: true })
  })

  it('calcula a saída ideal com o almoço real', () => {
    expect(saidaIdeal({ workStart: '09:00' })).toBe('18:00')
    expect(saidaIdeal({ workStart: '09:00', lunchStart: '12:00', lunchEnd: '12:30' })).toBe('17:30')
    expect(saidaIdeal({})).toBeNull()
  })

  it('lê horas como a app antiga', () => {
    expect(paraMinutos('9:05')).toBe(545)
    expect(paraMinutos('905')).toBeNull()
    expect(paraMinutos(5)).toBeNull()
  })
})

describe('banco de horas', () => {
  const dia = (data: string, workStart: string, workEnd: string) => ({ data, dados: { workStart, workEnd } })

  it('soma os saldos a partir da data de início', () => {
    const r = bancoDeHoras([
      dia('2026-03-03', '09:00', '23:00'),
      dia('2026-03-04', '09:00', '19:00'),
      dia('2026-03-05', '09:00', '17:30'),
    ])
    expect(r).toEqual({ totalMin: 30, dias: 2 })
  })

  it('ignora dias incompletos ou inválidos', () => {
    const r = bancoDeHoras([dia('2026-04-01', '18:00', '09:00'), { data: '2026-04-02', dados: { workStart: '09:00' } }])
    expect(r).toEqual({ totalMin: 0, dias: 0 })
  })
})

describe('formatos', () => {
  it('formata como a app antiga', () => {
    expect(formatarHoras(485)).toBe('8:05')
    expect(formatarSaldo(90)).toBe('+1h30m')
    expect(formatarSaldo(-60)).toBe('-1h')
    expect(formatarSaldo(0)).toBe('+0h')
  })
})

describe('novoExercicio', () => {
  it('cria no formato da app antiga e escolhe o ícone', () => {
    expect(novoExercicio(' Yoga matinal ', '30', 'Leve')).toEqual({ name: 'Yoga matinal', duration: 30, intensity: 'Leve', icon: '🧘' })
  })

  it('ignora nome vazio e minutos inválidos', () => {
    expect(novoExercicio('  ', '30', 'Leve')).toBeNull()
    expect(novoExercicio('Boxe', 'x', 'Leve')).toMatchObject({ duration: 0, icon: '🏃' })
  })
})
