import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RegistoRapido } from './RegistoRapido'
import { interpretar } from './registoTexto'

const aplicar = (t: string, d = {}, h?: string) => interpretar(t)?.aplicar(d, h)

describe('interpretar', () => {
  it('peso', () => {
    expect(aplicar('80,5 kg', {}, '08:00')).toEqual({ weight: '80.5', weightTime: '08:00' })
    expect(aplicar('peso 80')).toEqual({ weight: '80' })
    expect(interpretar('5 kg')).toBeNull()
    expect(interpretar('80')).toBeNull()
  })

  it('água soma ao que já existe', () => {
    expect(aplicar('2 copos', { waterCount: 3 })).toEqual({ waterCount: 5 })
    expect(aplicar('+1 copo')).toEqual({ waterCount: 1 })
    expect(interpretar('0 copos')).toBeNull()
  })

  it('passadeira em qualquer ordem', () => {
    expect(aplicar('35 min 2,01 km')).toEqual({ treadmillTime: '35', treadmillDistance: '2.01' })
    expect(aplicar('2 km, 30 minutos')).toEqual({ treadmillTime: '30', treadmillDistance: '2' })
    expect(interpretar('700 min 2 km')).toBeNull()
  })

  it('sono e trabalho', () => {
    expect(aplicar('dormi 23:30 7:15')).toEqual({ bedtime: '23:30', waketime: '07:15' })
    expect(aplicar('dormi 23h às 7h')).toEqual({ bedtime: '23:00', waketime: '07:00' })
    expect(interpretar('dormi 25:00 7:00')).toBeNull()
    expect(aplicar('entrada 9:00')).toEqual({ workStart: '09:00' })
    expect(aplicar('saída 18:30')).toEqual({ workEnd: '18:30' })
  })

  it('refeições acrescentam, com ou sem calorias', () => {
    const r = aplicar('almoço: arroz de pato 500', { meals: { lunch: [{ name: 'Sopa', cal: 80 }] } }, '12:30') as { meals: { lunch: unknown[] } }
    expect(r.meals.lunch).toEqual([{ name: 'Sopa', cal: 80 }, { name: 'arroz de pato', cal: 500, aiCalc: false, hora: '12:30' }])
    expect((aplicar('jantar sopa') as { meals: { dinner: { cal: number }[] } }).meals.dinner[0].cal).toBe(0)
    expect(interpretar('almoço')).toBeNull()
  })

  it('não adivinha o resto', () => {
    for (const t of ['', 'olá', 'comprar leite', '123']) expect(interpretar(t)).toBeNull()
  })
})

describe('RegistoRapido', () => {
  it('grava e permite anular, repondo os valores anteriores', async () => {
    const guardar = vi.fn()
    render(<RegistoRapido dia={{ weight: '81' }} horaAgora={() => '08:00'} onGuardar={guardar} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Registo rápido' }), '80 kg{Enter}')
    expect(guardar).toHaveBeenLastCalledWith({ weight: '80', weightTime: '08:00' })
    await user.click(screen.getByRole('button', { name: 'Anular' }))
    expect(guardar).toHaveBeenLastCalledWith({ weight: '81', weightTime: '' })
  })

  it('não grava o que não percebe e mantém o texto', async () => {
    const guardar = vi.fn()
    render(<RegistoRapido dia={{}} onGuardar={guardar} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Registo rápido' }), 'qualquer coisa{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('Não percebi')
    expect(guardar).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Registo rápido' })).toHaveValue('qualquer coisa')
  })
})
