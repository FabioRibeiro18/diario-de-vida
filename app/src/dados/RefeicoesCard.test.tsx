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

  it('calcula com IA, deixa confirmar e marca o item', async () => {
    const guardado = vi.fn()
    const calcular = vi.fn().mockResolvedValue({ kcal: 250, proteina: 10, carbo: 20, gordura: 5 })
    render(<RefeicoesCard dia={{}} diaAnterior={{}} historico={[]} onGuardar={guardado} calcularKcal={calcular} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Alimento em Almoço' }), 'Arroz')
    await user.click(screen.getByRole('button', { name: 'Calcular calorias com IA em Almoço' }))
    expect(await screen.findByDisplayValue('250')).toBeInTheDocument()
    expect(guardado).not.toHaveBeenCalled()
    await user.click(screen.getAllByRole('button', { name: 'Adicionar' })[1])
    expect(guardado).toHaveBeenCalledWith({ lunch: [{ name: 'Arroz', cal: 250, aiCalc: true }] })
  })

  it('não marca como IA se as calorias forem alteradas', async () => {
    const guardado = vi.fn()
    const calcular = vi.fn().mockResolvedValue({ kcal: 250, proteina: 0, carbo: 0, gordura: 0 })
    render(<RefeicoesCard dia={{}} diaAnterior={{}} historico={[]} onGuardar={guardado} calcularKcal={calcular} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Alimento em Almoço' }), 'Arroz')
    await user.click(screen.getByRole('button', { name: 'Calcular calorias com IA em Almoço' }))
    const kcal = await screen.findByDisplayValue('250')
    await user.clear(kcal)
    await user.type(kcal, '300')
    await user.click(screen.getAllByRole('button', { name: 'Adicionar' })[1])
    expect(guardado).toHaveBeenCalledWith({ lunch: [{ name: 'Arroz', cal: 300, aiCalc: false }] })
  })

  it('mostra o erro da IA e não adiciona nada', async () => {
    const guardado = vi.fn()
    render(<RefeicoesCard dia={{}} diaAnterior={{}} historico={[]} onGuardar={guardado} calcularKcal={vi.fn().mockRejectedValue(new Error('Limite diário.'))} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Alimento em Jantar' }), 'Sopa')
    await user.click(screen.getByRole('button', { name: 'Calcular calorias com IA em Jantar' }))
    expect(await screen.findByText('Limite diário.')).toBeInTheDocument()
    expect(guardado).not.toHaveBeenCalled()
  })

  it('mostra nomes com HTML como texto', () => {
    const nome = '<img src=x onerror="window.__xss=1">'
    montar({ lunch: [{ name: nome, cal: 1 }] })
    expect(screen.getByText(nome)).toBeInTheDocument()
    expect(document.querySelector('.itens img')).toBeNull()
  })
})
