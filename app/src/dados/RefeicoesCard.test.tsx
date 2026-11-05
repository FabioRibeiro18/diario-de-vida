import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { RefeicoesCard } from './RefeicoesCard'
import type { DayData } from './dayStore'
import type { Refeicoes } from './refeicoes'

function montar(meals: Refeicoes = {}, anterior: Refeicoes = {}, historico: DayData[] = []) {
  const guardado = vi.fn()
  function Teste() {
    const [atual, setAtual] = useState(meals)
    return (
      <RefeicoesCard
        dia={{ meals: atual }}
        diaAnterior={{ meals: anterior }}
        historico={historico}
        onGuardar={(r) => {
          guardado(r)
          setAtual(r)
        }}
      />
    )
  }
  render(<Teste />)
  return { guardado, user: userEvent.setup() }
}

describe('RefeicoesCard', () => {
  it('adiciona uma refeição, limpa o formulário e volta ao nome', async () => {
    const { guardado, user } = montar()
    const nome = screen.getByRole('textbox', { name: 'Alimento em Almoço' })
    await user.type(nome, 'Arroz')
    await user.type(screen.getByRole('spinbutton', { name: 'Calorias em Almoço' }), '500')
    await user.click(screen.getAllByRole('button', { name: 'Adicionar' })[1])
    expect(guardado).toHaveBeenCalledWith({ lunch: [{ name: 'Arroz', cal: 500, aiCalc: false }] })
    expect(screen.getByText('Arroz')).toBeInTheDocument()
    expect(nome).toHaveValue('')
    expect(nome).toHaveFocus()
  })

  it('adiciona com Enter e não grava sem nome', async () => {
    const { guardado, user } = montar()
    const nome = screen.getByRole('textbox', { name: 'Alimento em Jantar' })
    await user.type(nome, '{Enter}')
    expect(guardado).not.toHaveBeenCalled()
    await user.type(nome, 'Sopa{Enter}')
    expect(guardado).toHaveBeenCalledWith({ dinner: [{ name: 'Sopa', cal: 0, aiCalc: false }] })
  })

  it('soma o total do dia', () => {
    montar({ lunch: [{ name: 'A', cal: 300 }], dinner: [{ name: 'B', cal: '200' }] })
    expect(screen.getByText('500')).toBeInTheDocument()
  })

  it('remove e permite anular, repondo os campos originais', async () => {
    const original = { name: 'Arroz', cal: 500, aiCalc: true }
    const { guardado, user } = montar({ lunch: [original] })
    await user.click(screen.getByRole('button', { name: 'Remover Arroz' }))
    expect(guardado).toHaveBeenLastCalledWith({ lunch: [] })
    await user.click(screen.getByRole('button', { name: 'Anular' }))
    expect(guardado).toHaveBeenLastCalledWith({ lunch: [original] })
    expect(screen.queryByRole('button', { name: 'Anular' })).toBeNull()
  })

  it('repete o dia anterior e avisa quando não há nada novo', async () => {
    const { guardado, user } = montar({}, { lunch: [{ name: 'Sopa', cal: 100 }] })
    await user.click(screen.getByRole('button', { name: /Repetir dia anterior/ }))
    expect(guardado).toHaveBeenCalledTimes(1)
    expect(screen.getByText('1 refeição repetida.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Repetir dia anterior/ }))
    expect(guardado).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Já estava tudo igual ao dia anterior.')).toBeInTheDocument()
  })

  it('adiciona a partir do histórico', async () => {
    const { guardado, user } = montar({}, {}, [{ meals: { snacks: [{ name: 'Maçã', cal: 80 }] } }])
    await user.click(screen.getByRole('button', { name: 'Maçã · 80' }))
    expect(guardado).toHaveBeenCalledWith({ snacks: [{ name: 'Maçã', cal: 80, aiCalc: false }] })
  })

  it('mostra nomes com HTML como texto', () => {
    const nome = '<img src=x onerror="window.__xss=1">'
    montar({ lunch: [{ name: nome, cal: 1 }] })
    expect(screen.getByText(nome)).toBeInTheDocument()
    expect(document.querySelector('.itens img')).toBeNull()
  })
})
