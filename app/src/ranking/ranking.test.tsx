import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RankingPage } from './RankingPage'
import { juntarPessoas, type LinhaRanking } from './pessoas'

const l = (nome: string, valor: number, eu = false): LinhaRanking => ({ pos: 1, nome, valor, eu })

describe('treino de cada um', () => {
  it('junta as métricas numa ficha por pessoa, comigo primeiro', () => {
    const r = juntarPessoas([l('Ana', 5), l('Eu', 3, true)], [l('Eu', 60, true)], [l('Ana', 2)])
    expect(r).toEqual([
      { nome: 'Eu', eu: true, km: 3, min: 60, dias: 0 },
      { nome: 'Ana', eu: false, km: 5, min: 0, dias: 2 },
    ])
  })

  it('mostra a ficha com velocidade e muda de período', async () => {
    const pedir = vi.fn(async (metrica: string) => (metrica === 'km' ? [l('Eu', 3, true)] : metrica === 'min' ? [l('Eu', 60, true)] : [l('Eu', 2, true)]))
    render(<RankingPage pedir={pedir} />)
    expect(await screen.findByRole('heading', { name: 'Eu (tu)' })).toBeInTheDocument()
    expect(screen.getByText('Velocidade média: 3 km/h')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Este mês' }))
    expect(pedir).toHaveBeenCalledWith('km', 'mes')
  })

  it('avisa quando falha', async () => {
    render(<RankingPage pedir={vi.fn().mockRejectedValue(new Error('x'))} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('internet')
  })
})
