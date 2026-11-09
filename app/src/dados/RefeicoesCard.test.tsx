import { kcalPara, pesquisarAlimentos } from './alimentos'
import { render, screen, within } from '@testing-library/react'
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

describe('pesquisa de alimentos', () => {
  it('filtra resultados inválidos e não envia mais do que o nome', async () => {
    const ler = vi.fn().mockResolvedValue(JSON.stringify({ products: [
      { product_name: 'Iogurte', brands: 'Marca, Outra', nutriments: { 'energy-kcal_100g': 94.4 } },
      { product_name: 'Iogurte', brands: 'Marca', nutriments: { 'energy-kcal_100g': 94 } },
      { product_name: 'Sem calorias', nutriments: {} },
      { product_name: 'Erro', nutriments: { 'energy-kcal_100g': 5000 } },
      { nutriments: { 'energy-kcal_100g': 50 } },
    ] }))
    expect(await pesquisarAlimentos(' iogurte grego ', ler)).toEqual([{ nome: 'Iogurte', marca: 'Marca', kcal100: 94 }])
    const url = new URL(ler.mock.calls[0][0])
    expect(url.hostname).toBe('world.openfoodfacts.org')
    expect(url.searchParams.get('search_terms')).toBe('iogurte grego')
    expect(await pesquisarAlimentos('  ', ler)).toEqual([])
    expect(kcalPara(94, 150)).toBe(141)
  })

  it('escolhe um resultado, calcula pelas gramas e adiciona', async () => {
    const guardar = vi.fn()
    const pesquisar = vi.fn(async () => [{ nome: 'Iogurte', marca: 'Marca', kcal100: 100 }])
    render(<RefeicoesCard dia={{}} diaAnterior={{}} historico={[]} onGuardar={guardar} pesquisarAlimento={pesquisar} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Alimento em Almoço' }), 'iogurte')
    await user.click(screen.getByRole('button', { name: 'Pesquisar alimento em Almoço' }))
    await user.click(await screen.findByRole('button', { name: /Iogurte · Marca · 100 kcal/ }))
    const g = screen.getByRole('textbox', { name: 'Gramas em Almoço' })
    await user.clear(g)
    await user.type(g, '150')
    expect(screen.getByRole('spinbutton', { name: 'Calorias em Almoço' })).toHaveValue(150)
    await user.click(within(screen.getByRole('textbox', { name: 'Alimento em Almoço' }).closest('form') as HTMLElement).getByRole('button', { name: 'Adicionar' }))
    expect(guardar.mock.lastCall?.[0].lunch[0]).toMatchObject({ name: 'Iogurte (Marca)', cal: 150 })
  })

  it('explica quando falha', async () => {
    render(<RefeicoesCard dia={{}} diaAnterior={{}} historico={[]} onGuardar={vi.fn()} pesquisarAlimento={vi.fn().mockRejectedValue(new Error('x'))} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Alimento em Jantar' }), 'sopa')
    await user.click(screen.getByRole('button', { name: 'Pesquisar alimento em Jantar' }))
    expect(await screen.findByText(/Não foi possível pesquisar/)).toBeInTheDocument()
  })
})

describe('RefeicoesCard com a ementa', () => {
  it('mostra o prato da ementa com as calorias da IA e regista-o com um clique', async () => {
    const guardado = vi.fn()
    const calcular = vi.fn().mockResolvedValue({ kcal: 620, proteina: 30, carbo: 70, gordura: 20 })
    render(<RefeicoesCard dia={{}} diaAnterior={{}} historico={[]} onGuardar={guardado} calcularKcal={calcular} horaAgora={() => '13:05'} ementa={[{ momento: 'lunch', texto: 'Arroz de pato' }]} />)
    expect(await screen.findByText(/~620 kcal/)).toBeInTheDocument()
    expect(calcular).toHaveBeenCalledTimes(1)
    expect(calcular).toHaveBeenCalledWith('Arroz de pato')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Registar Arroz de pato da ementa' }))
    expect(guardado).toHaveBeenCalledWith({ lunch: [{ name: 'Arroz de pato', cal: 620, aiCalc: true, hora: '13:05' }] })
  })

  it('sem estimativa da IA regista na mesma, com 0 kcal e sem marca de IA', async () => {
    const guardado = vi.fn()
    render(<RefeicoesCard dia={{}} diaAnterior={{}} historico={[]} onGuardar={guardado} calcularKcal={vi.fn().mockRejectedValue(new Error('x'))} ementa={[{ momento: 'dinner', texto: 'Sopa' }]} />)
    expect(await screen.findByText(/sem estimativa/)).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Registar Sopa da ementa' }))
    expect(guardado).toHaveBeenCalledWith({ dinner: [{ name: 'Sopa', cal: 0, aiCalc: false }] })
  })

  it('esconde o prato que já foi registado nessa refeição', () => {
    render(<RefeicoesCard dia={{ meals: { lunch: [{ name: 'arroz de pato', cal: 600 }] } }} diaAnterior={{}} historico={[]} onGuardar={vi.fn()} ementa={[{ momento: 'lunch', texto: 'Arroz de pato' }]} />)
    expect(screen.queryByRole('button', { name: 'Registar Arroz de pato da ementa' })).not.toBeInTheDocument()
  })
})
