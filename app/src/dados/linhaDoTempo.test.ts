import { describe, expect, it } from 'vitest'
import { eventosDoDia } from './linhaDoTempo'
import { adicionar } from './refeicoes'

describe('eventosDoDia', () => {
  it('ordena por hora e deixa o que não tem hora no fim', () => {
    const r = eventosDoDia({
      workStart: '09:00',
      waketime: '07:15',
      bedtime: '23:30',
      weight: '82,4',
      weightTime: '7:40',
      meals: { lunch: [{ name: 'Arroz', cal: 500, hora: '12:30' }, { name: 'Sopa', cal: 100 }] },
      treadmillDistance: '3',
      treadmillTime: '30',
    })
    expect(r.map((e) => e.hora)).toEqual(['07:15', '07:40', '09:00', '12:30', null, null])
    expect(r[0].detalhe).toContain('7,8 h de sono')
    expect(r[1].titulo).toBe('Pesagem: 82,4 kg')
    expect(r[4].titulo).toBe('Sopa')
    expect(r[5]).toMatchObject({ titulo: 'Passadeira', detalhe: '30 min · 3 km' })
  })

  it('devolve lista vazia num dia sem registos e aguenta dados inválidos', () => {
    expect(eventosDoDia({})).toEqual([])
    expect(eventosDoDia({ meals: 'lixo', exercises: [null, { name: 3 }], waketime: 'x', weight: 'y', journalEntry: '  ' })).toEqual([])
  })

  it('inclui trabalho, exercício e diário', () => {
    const r = eventosDoDia({ workStart: '09:00', workEnd: '18:00', lunchStart: '13:00', exercises: [{ name: 'Yoga', duration: 20 }], journalEntry: 'Olá' })
    expect(r.map((e) => e.titulo)).toEqual(['Entrada no trabalho', 'Pausa de almoço', 'Saída do trabalho', 'Yoga', 'Escreveste no diário'])
    expect(r[2].detalhe).toBe('8h00 trabalhadas')
  })

  it('usa a hora guardada nas refeições novas', () => {
    expect(adicionar({}, 'lunch', 'Arroz', 500, false, '12:30').lunch).toEqual([{ name: 'Arroz', cal: 500, aiCalc: false, hora: '12:30' }])
    expect(adicionar({}, 'lunch', 'Arroz', 500).lunch).toEqual([{ name: 'Arroz', cal: 500, aiCalc: false }])
  })
})
