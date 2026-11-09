import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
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

  it('já não pede Como correu nem Foco, e não mexe no que estava gravado', async () => {
    const { guardado } = montar({ workMood: 'Antigo', workFocus: 7, workStart: '09:00' })
    expect(screen.queryByLabelText('Como correu')).toBeNull()
    expect(screen.queryByLabelText(/Foco/)).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Guardar trabalho' }))
    expect(guardado).not.toHaveBeenCalled()
  })

  it('marca o dia como folga e conta -8h', async () => {
    const { guardado } = montar({})
    await userEvent.setup().selectOptions(screen.getByLabelText('Tipo de dia'), 'folga')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Guardar trabalho' }))
    expect(guardado).toHaveBeenCalledWith({ workOff: 'folga' })
    expect(screen.getByText('-8h')).toBeInTheDocument()
    expect(screen.getByText('Folga')).toBeInTheDocument()
  })

  it('ao fim de semana mostra Descanso em vez do aviso', () => {
    comEstado({ workStart: '09:00', workEnd: '00:00' }, (p) => <TrabalhoCard {...p} data="2026-11-07" todosOsDias={[]} horaAgora={() => '09:15'} />)
    expect(screen.getByText('Descanso')).toBeInTheDocument()
    expect(screen.queryByText(/não conta para o banco de horas/)).toBeNull()
  })

  it('avisa quando a saída é anterior à entrada', () => {
    montar({ workStart: '18:00', workEnd: '09:00' })
    expect(screen.getByText(/não conta para o banco de horas/)).toBeInTheDocument()
  })
})
