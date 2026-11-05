import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DiarioCard, ExercicioCard } from './ExercicioDiarioCards'
import { TrabalhoCard } from './TrabalhoCard'
import type { DayData } from './dayStore'

function comEstado(inicial: DayData, Card: (p: { dia: DayData; onGuardar: (p: DayData) => void }) => React.ReactNode) {
  const guardado = vi.fn()
  function Teste() {
    const [dia, setDia] = useState(inicial)
    return Card({ dia, onGuardar: (p) => { guardado(p); setDia((d) => ({ ...d, ...p })) } })
  }
  const r = render(<Teste />)
  return { guardado, ...r }
}

describe('TrabalhoCard', () => {
  const montar = (dia: DayData, todos = [{ data: '2026-04-01', dados: { workStart: '09:00', workEnd: '19:00' } }]) =>
    comEstado(dia, (p) => <TrabalhoCard {...p} todosOsDias={todos} horaAgora={() => '09:15'} />)

  it('mostra as horas, o saldo, a saída ideal e o banco', () => {
    montar({ workStart: '09:00', workEnd: '18:30' })
    expect(screen.getByText('8:30')).toBeInTheDocument()
    expect(screen.getByText('+0h30m')).toBeInTheDocument()
    expect(screen.getByText('18:00')).toBeInTheDocument()
    expect(screen.getByText('+1h')).toBeInTheDocument()
    expect(screen.getByText('Banco de horas em 1 dia')).toBeInTheDocument()
  })

  it('marca a hora atual e grava só o que mudou', async () => {
    const { guardado } = montar({ workNotes: 'manter' })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Marcar entrada agora' }))
    expect(screen.getByLabelText('Entrada')).toHaveValue('09:15')
    await user.click(screen.getByRole('button', { name: 'Guardar trabalho' }))
    expect(guardado).toHaveBeenCalledWith({ workStart: '09:15' })
  })

  it('mantém um humor antigo que já não está na lista', () => {
    montar({ workMood: 'Humor antigo' })
    expect(screen.getByLabelText('Como correu')).toHaveValue('Humor antigo')
  })

  it('avisa quando a saída é anterior à entrada', () => {
    montar({ workStart: '18:00', workEnd: '09:00' })
    expect(screen.getByText(/não conta para o banco de horas/)).toBeInTheDocument()
  })
})

describe('ExercicioCard', () => {
  const montar = (dia: DayData) => comEstado(dia, (p) => <ExercicioCard {...p} />)

  it('adiciona e limpa o formulário', async () => {
    const { guardado } = montar({})
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Exercício'), 'Corrida')
    await user.type(screen.getByLabelText('Minutos'), '30')
    await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }))
    expect(guardado).toHaveBeenCalledWith({ exercises: [{ name: 'Corrida', duration: 30, intensity: 'Moderado', icon: '🏃' }] })
    expect(screen.getByLabelText('Exercício')).toHaveValue('')
  })

  it('remove e anula com os campos originais', async () => {
    const item = { name: 'Yoga', duration: 20, extra: 1 }
    const { guardado } = montar({ exercises: [item] })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Remover Yoga' }))
    expect(guardado).toHaveBeenLastCalledWith({ exercises: [] })
    await user.click(screen.getByRole('button', { name: 'Anular' }))
    expect(guardado).toHaveBeenLastCalledWith({ exercises: [item] })
  })
})

describe('DiarioCard', () => {
  const montar = (dia: DayData) => comEstado(dia, (p) => <DiarioCard {...p} />)

  it('guarda sozinho depois de parar de escrever', () => {
    vi.useFakeTimers()
    try {
      const { guardado } = montar({})
      fireEvent.change(screen.getByLabelText('Como foi o dia'), { target: { value: 'Um bom dia' } })
      expect(guardado).not.toHaveBeenCalled()
      act(() => { vi.advanceTimersByTime(800) })
      expect(guardado).toHaveBeenCalledWith({ journalEntry: 'Um bom dia' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('guarda logo ao sair do campo, sem repetir', () => {
    vi.useFakeTimers()
    try {
      const { guardado } = montar({})
      const campo = screen.getByLabelText('Gratidão')
      fireEvent.change(campo, { target: { value: 'Família' } })
      fireEvent.blur(campo)
      expect(guardado).toHaveBeenCalledTimes(1)
      act(() => { vi.advanceTimersByTime(2000) })
      expect(guardado).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('não perde o texto ao mudar de dia', () => {
    const { guardado, unmount } = montar({})
    fireEvent.change(screen.getByLabelText('Melhor momento'), { target: { value: 'Praia' } })
    unmount()
    expect(guardado).toHaveBeenCalledWith({ bestMoment: 'Praia' })
  })

  it('grava os níveis', () => {
    const { guardado } = montar({ energyLevel: '5' })
    expect(screen.getByLabelText('Energia (1 a 10)')).toHaveValue('5')
    fireEvent.change(screen.getByLabelText('Stress (1 a 10)'), { target: { value: '3' } })
    expect(guardado).toHaveBeenCalledWith({ stressLevel: '3' })
  })
})
