import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TrabalhoHistorico } from './TrabalhoHistorico'

const dias = [
  { data: '2026-10-30', dados: { workStart: '09:00', workEnd: '18:00' } },
  { data: '2026-11-02', dados: { workStart: '09:00', workEnd: '18:30' } },
  { data: '2026-11-03', dados: { workStart: '09:00', workEnd: '17:00', lunchStart: '13:00', lunchEnd: '13:30' } },
  { data: '2026-11-04', dados: { workStart: '09:00' } },
  { data: '2026-11-05', dados: { workStart: '09:00', workEnd: '00:00' } },
  { data: '2026-11-06', dados: { weight: 80 } },
]

describe('TrabalhoHistorico', () => {
  it('lista os dias do mês com totais e marca os incompletos', () => {
    render(<TrabalhoHistorico todosOsDias={dias} hoje="2026-11-09" onAbrir={() => {}} onMarcar={() => {}} />)
    const linhas = screen.getAllByRole('row')
    // cabeçalho + 4 dias com trabalho + total
    expect(linhas).toHaveLength(6)
    expect(screen.getByText('falta saída')).toBeInTheDocument()
    expect(screen.getByText('inválido')).toBeInTheDocument()
    const total = linhas[linhas.length - 1]
    expect(within(total).getByText('2 dias')).toBeInTheDocument()
    expect(within(total).getByText('16:00')).toBeInTheDocument()
    expect(within(total).getByText('+0h')).toBeInTheDocument()
  })

  it('muda de mês e abre o dia escolhido', async () => {
    const onAbrir = vi.fn()
    render(<TrabalhoHistorico todosOsDias={dias} hoje="2026-11-09" onAbrir={onAbrir} onMarcar={() => {}} />)
    const user = userEvent.setup()
    expect(screen.getByRole('button', { name: 'Mês seguinte' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(screen.getByText('outubro de 2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Abrir 2026-10-30' }))
    expect(onAbrir).toHaveBeenCalledWith('2026-10-30')
  })

  it('folga tira 8h ao mês, férias não mexem no saldo', () => {
    const comAusencias = [
      { data: '2026-11-02', dados: { workStart: '09:00', workEnd: '20:00' } },
      { data: '2026-11-05', dados: { workOff: 'ferias' } },
      { data: '2026-11-06', dados: { workOff: 'folga', workStart: '09:00' } },
    ]
    render(<TrabalhoHistorico todosOsDias={comAusencias} hoje="2026-11-09" onAbrir={() => {}} onMarcar={() => {}} />)
    expect(screen.getByText('folga -8h')).toBeInTheDocument()
    expect(screen.getByText('férias')).toBeInTheDocument()
    const total = screen.getAllByRole('row').at(-1)!
    expect(total).toHaveTextContent('1 dia · 1 folga · 1 de férias')
    expect(within(total).getByText('-6h')).toBeInTheDocument()
    expect(screen.getByText('Férias em 2026: 1 dia até hoje')).toBeInTheDocument()
  })

  it('marca um período só nos dias úteis', async () => {
    const onMarcar = vi.fn()
    render(<TrabalhoHistorico todosOsDias={[]} hoje="2026-11-09" onAbrir={() => {}} onMarcar={onMarcar} />)
    const user = userEvent.setup()
    await user.click(screen.getByText('Marcar férias ou folgas num período'))
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-13' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-17' } })
    await user.click(screen.getByRole('button', { name: 'Marcar 3 dias úteis' }))
    expect(onMarcar).toHaveBeenCalledWith(['2026-11-13', '2026-11-16', '2026-11-17'], { workOff: 'ferias' })
    expect(screen.getByRole('status')).toHaveTextContent('3 dias marcados como férias.')
  })
})
