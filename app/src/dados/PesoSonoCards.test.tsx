import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PesoCard, SonoCard } from './PesoSonoCards'
import type { DayData } from './dayStore'

function montarPeso(inicial: DayData, historico = [{ data: '2026-11-04', dados: { weight: '81', height: '175', weightGoal: '75' } }]) {
  const guardado = vi.fn()
  function Teste() {
    const [dia, setDia] = useState(inicial)
    return (
      <PesoCard
        dia={dia}
        historico={historico}
        horaAgora={() => '08:15'}
        onGuardar={(p) => {
          guardado(p)
          setDia({ ...dia, ...p })
        }}
      />
    )
  }
  render(<Teste />)
  return { guardado, user: userEvent.setup() }
}

describe('PesoCard', () => {
  it('grava o peso com a hora e mostra IMC e objetivo', async () => {
    const { guardado, user } = montarPeso({})
    await user.type(screen.getByLabelText('Peso (kg)'), '80,5')
    await user.click(screen.getByRole('button', { name: 'Guardar peso' }))
    expect(guardado).toHaveBeenCalledWith({ weight: '80.5', weightTime: '08:15' })
    expect(screen.getByText('80,5')).toBeInTheDocument()
    expect(screen.getByText(/IMC 26,3 · Excesso de peso/)).toBeInTheDocument()
    expect(screen.getByText('Faltam 5,5 kg para o objetivo')).toBeInTheDocument()
  })

  it('mostra o erro e não grava valores inválidos', async () => {
    const { guardado, user } = montarPeso({})
    await user.type(screen.getByLabelText('Peso (kg)'), '5')
    await user.click(screen.getByRole('button', { name: 'Guardar peso' }))
    expect(screen.getByRole('alert')).toHaveTextContent('entre 20 e 400')
    expect(guardado).not.toHaveBeenCalled()
  })

  it('não grava altura e objetivo herdados se não mudaram', async () => {
    const { guardado, user } = montarPeso({})
    await user.type(screen.getByLabelText('Peso (kg)'), '80')
    await user.click(screen.getByRole('button', { name: 'Guardar peso' }))
    expect(guardado.mock.calls[0][0]).not.toHaveProperty('height')
    expect(guardado.mock.calls[0][0]).not.toHaveProperty('weightGoal')
  })
})

describe('SonoCard', () => {
  it('mostra as horas e grava só o campo alterado', async () => {
    const guardar = vi.fn()
    render(<SonoCard dia={{ bedtime: '23:30', waketime: '07:00' }} onGuardar={guardar} />)
    expect(screen.getByText('7,5')).toBeInTheDocument()
    expect(screen.getByText('Sono ideal')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Acordar'), { target: { value: '08:00' } })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Guardar sono' }))
    expect(guardar).toHaveBeenCalledWith({ waketime: '08:00' })
  })

  it('não grava se nada mudou e aguenta um dia vazio', async () => {
    const guardar = vi.fn()
    render(<SonoCard dia={{}} onGuardar={guardar} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Guardar sono' }))
    expect(guardar).not.toHaveBeenCalled()
    expect(screen.getByText('—')).toBeInTheDocument()
  })
})
