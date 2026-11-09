import { render, screen, within } from '@testing-library/react'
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
    render(<TrabalhoHistorico todosOsDias={dias} hoje="2026-11-09" onAbrir={() => {}} />)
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
    render(<TrabalhoHistorico todosOsDias={dias} hoje="2026-11-09" onAbrir={onAbrir} />)
    const user = userEvent.setup()
    expect(screen.getByRole('button', { name: 'Mês seguinte' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(screen.getByText('outubro de 2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Abrir 2026-10-30' }))
    expect(onAbrir).toHaveBeenCalledWith('2026-10-30')
  })
})
