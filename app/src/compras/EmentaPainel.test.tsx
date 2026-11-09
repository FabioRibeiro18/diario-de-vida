import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EmentaPainel } from './EmentaPainel'
import { definirRefeicao } from './ementa'
import { LISTA_VAZIA, type ListaStore } from './lista'

describe('EmentaPainel com calorias', () => {
  it('estima com IA cada prato da semana e soma o dia', async () => {
    let l = definirRefeicao(LISTA_VAZIA, '2026-11-09', 'almoco', 'Arroz de pato')
    l = definirRefeicao(l, '2026-11-09', 'jantar', 'Sopa')
    const calcular = vi.fn((nome: string) => Promise.resolve({ kcal: nome === 'Sopa' ? 150 : 620, proteina: 0, carbo: 0, gordura: 0 }))
    render(<EmentaPainel store={{ alterar: vi.fn() } as unknown as ListaStore} lista={l} hoje="2026-11-09" chave="2026-11" novo={() => ({ id: 'n', agora: 1 })} comDesfazer={vi.fn()} calcularKcal={calcular} />)
    expect(await screen.findByText('~620 kcal')).toBeInTheDocument()
    expect(await screen.findByText('~150 kcal')).toBeInTheDocument()
    expect(await screen.findByText(/hoje · ~770 kcal/)).toBeInTheDocument()
    expect(calcular).toHaveBeenCalledTimes(2)
  })

  it('mostra porque a IA falhou', async () => {
    const l = definirRefeicao(LISTA_VAZIA, '2026-11-09', 'almoco', 'Arroz de pato')
    render(<EmentaPainel store={{ alterar: vi.fn() } as unknown as ListaStore} lista={l} hoje="2026-11-09" chave="2026-11" novo={() => ({ id: 'n', agora: 1 })} comDesfazer={vi.fn()} calcularKcal={vi.fn().mockRejectedValue(new Error('Limite diário de IA atingido.'))} />)
    expect(await screen.findByText('Limite diário de IA atingido.')).toBeInTheDocument()
  })
})
