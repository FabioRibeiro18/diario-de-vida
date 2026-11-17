import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TrabalhoPage } from './TrabalhoPage'
import { createDayStore, type DayData, type RemoteDays } from './dayStore'
import { calcularDia, diasUteis, feriado, lerDuracao, pascoa } from './trabalho'

const DIAS: Record<string, DayData> = {
  '2026-10-30': { workStart: '09:00', workEnd: '18:00' },
  '2026-11-02': { workStart: '09:00', workEnd: '20:00' },
  '2026-11-03': { workStart: '09:00', workEnd: '00:00' },
  '2026-11-05': { workOff: 'ferias' },
  '2026-11-06': { workOff: 'folga' },
  '2026-11-07': { workStart: '09:00', workEnd: '00:00' },
  '2026-11-09': { workStart: '09:00' },
}

function montar() {
  const m = new Map<string, string>()
  const remote: RemoteDays = {
    fetchRange: vi.fn(async (from: string, to: string) =>
      Object.entries(DIAS).filter(([d]) => d >= from && d <= to).map(([date, dados]) => ({ date, dados, versao: 1 }))),
    mergeDay: vi.fn(async (_d: string, patch: DayData) => ({ versao: 2, dados: patch })),
  }
  const store = createDayStore({
    remote,
    storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) },
    uid: 'u1',
    setTimer: () => {},
  })
  render(<TrabalhoPage store={store} hoje="2026-11-09" />)
  return { store }
}

describe('TrabalhoPage', () => {
  it('mostra as horas de cada dia no calendário e os totais do mês', async () => {
    montar()
    const grelha = screen.getByRole('group', { name: 'Dias do mês' })
    expect(await within(grelha).findByRole('button', { name: '2026-11-02, 10:00, +2h' })).toBeInTheDocument()
    expect(within(grelha).getByRole('button', { name: '2026-11-03, inválido' })).toBeInTheDocument()
    expect(within(grelha).getByRole('button', { name: '2026-11-05, Férias' })).toBeInTheDocument()
    expect(within(grelha).getByRole('button', { name: '2026-11-06, Folga, -8h' })).toBeInTheDocument()
    expect(within(grelha).getByRole('button', { name: '2026-11-09, 09:00, a trabalhar' })).toBeInTheDocument()
    expect(within(grelha).getByRole('button', { name: '2026-11-07, Descanso' })).toBeInTheDocument()
    expect(within(grelha).getByRole('button', { name: '2026-11-08, Descanso' })).toBeInTheDocument()
    const resumo = screen.getByRole('region', { name: 'Resumo do trabalho' })
    // outubro +0h, novembro +2h e -8h da folga
    expect(resumo).toHaveTextContent('Banco de horas-6h')
    expect(resumo).toHaveTextContent('Saldo do mês-6h')
    expect(resumo).toHaveTextContent('Férias em 20261 dia')
  })

  it('clicar num dia abre-o para editar e guarda nesse dia', async () => {
    const { store } = montar()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '2026-11-02, 10:00, +2h' }))
    expect(screen.getByLabelText('Saída')).toHaveValue('20:00')
    fireEvent.change(screen.getByLabelText('Saída'), { target: { value: '18:00' } })
    await user.click(screen.getByRole('button', { name: 'Guardar trabalho' }))
    expect(store.getDay('2026-11-02').workEnd).toBe('18:00')
  })

  it('regista horas extra com projeto ou desenvolvimento e soma o mês', async () => {
    const { store } = montar()
    const user = userEvent.setup()
    await screen.findByRole('button', { name: '2026-11-02, 10:00, +2h' })
    await user.selectOptions(screen.getByLabelText('Tipo'), 'desenvolvimento')
    await user.type(screen.getByLabelText('Projeto / tema'), 'Portal')
    await user.type(screen.getByLabelText('Horas'), '1,5')
    await user.click(screen.getByRole('button', { name: 'Adicionar horas extra' }))
    const lista = screen.getByRole('list', { name: 'Horas extra do dia' })
    expect(lista).toHaveTextContent('DesenvolvimentoPortal1:30')
    expect(store.getDay('2026-11-09').extraWork).toEqual([expect.objectContaining({ tipo: 'desenvolvimento', nome: 'Portal', mins: 90 })])
    expect(screen.getByText(/Este mês:/)).toHaveTextContent('Este mês: 1:30 — Desenvolvimento · Portal 1:30')

    await user.type(screen.getByLabelText('Horas'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Adicionar horas extra' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Indica as horas')
  })

  it('mostra os feriados nacionais e de Lisboa', async () => {
    expect(pascoa(2026)).toBe('2026-04-05')
    expect(feriado('2026-04-03')).toBe('Sexta-feira Santa')
    expect(feriado('2026-06-04')).toBe('Corpo de Deus')
    expect(feriado('2026-06-13')).toBe('Santo António (Lisboa)')
    expect(feriado('2026-12-08')).toBe('Imaculada Conceição')
    expect(feriado('2026-11-09')).toBeNull()
    expect(diasUteis('2026-12-07', '2026-12-09')).toEqual(['2026-12-07', '2026-12-09'])
    // a trabalhar num sábado ou feriado, tudo conta como extra
    expect(calcularDia({ workStart: '09:00', workEnd: '13:00', lunchStart: '13:00', lunchEnd: '13:00' }, '2026-11-07')?.saldo).toBe(240)
    expect(calcularDia({ workOff: 'folga' }, '2026-12-08')?.saldo).toBe(-0)
    montar()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Mês seguinte' }))
    expect(await screen.findByRole('button', { name: '2026-12-08, Feriado, Imaculada Conceição' })).toBeInTheDocument()
  })

  it('muda de mês', async () => {
    montar()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(await screen.findByRole('button', { name: '2026-10-30, 8:00, +0h' })).toBeInTheDocument()
  })

  it('marca um período só nos dias úteis', async () => {
    const { store } = montar()
    const user = userEvent.setup()
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-13' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-17' } })
    await user.click(screen.getByRole('button', { name: 'Marcar 3 dias úteis' }))
    expect(screen.getByRole('status')).toHaveTextContent('3 dias marcados como férias.')
    expect(store.getDay('2026-11-16').workOff).toBe('ferias')
    expect(store.getDay('2026-11-14').workOff).toBeUndefined()
  })
})

describe('lerDuracao', () => {
  it('aceita vários formatos de horas', () => {
    expect(['1:30', '1h30', '1,5', '2', '90m', 'abc', ''].map(lerDuracao)).toEqual([90, 90, 90, 120, 90, 0, 0])
  })
})
