import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Paleta } from './Paleta'
import { pesquisar, recolherItens, type ItemPaleta } from './pesquisa'

afterEach(cleanup)

const item = (titulo: string, grupo = 'Casa'): ItemPaleta => ({ id: titulo, titulo, grupo, destino: { pagina: 'compras' } })

describe('pesquisa', () => {
  it('ignora acentos e maiúsculas e exige todas as palavras', () => {
    const itens = [item('Açúcar amarelo'), item('Açúcar'), item('Café')]
    expect(pesquisar('ACUCAR', itens).map((i) => i.titulo)).toEqual(['Açúcar amarelo', 'Açúcar'])
    expect(pesquisar('acucar amarelo', itens).map((i) => i.titulo)).toEqual(['Açúcar amarelo'])
    expect(pesquisar('   ', itens)).toEqual([])
  })

  it('o título que começa pelo termo aparece antes do que só o contém', () => {
    const itens = [item('Pão de leite'), item('Leite')]
    expect(pesquisar('leite', itens).map((i) => i.titulo)).toEqual(['Leite', 'Pão de leite'])
  })

  it('reúne refeições, casa, eventos e movimentos com o destino certo', () => {
    const itens = recolherItens({
      dias: [
        { data: '2026-11-01', dados: { meals: { lunch: [{ name: 'Arroz', cal: 300 }] } } },
        { data: '2026-11-05', dados: { meals: { lunch: [{ name: 'Arroz', cal: 300 }] } } },
      ],
      lista: { months: { '2026-11': { items: [{ id: '1', name: 'Leite', qty: '', cat: 'frescos', done: false, at: 0, doneAt: 0 }], buys: [] } }, updatedAt: 0, despensa: [{ id: '2', name: 'leite', cat: 'frescos', tem: true, at: 0 }] },
      mes: '2026-11',
      eventos: [{ tipo: 'pessoal', id: 'e', data: '2026-11-09', inicio: '10:00', dataFim: '2026-11-09', fim: '11:00', titulo: 'Dentista', detalhes: '' }],
      movimentos: [{ id: 'm', data: '2026-11-02', descricao: '', comerciante: 'Continente', centimos: -1250, categoria: 'Compras', origem: 'regra' }],
    })
    expect(itens.filter((i) => i.grupo === 'Refeições')[0].destino).toEqual({ pagina: 'dia', data: '2026-11-05' })
    expect(itens.filter((i) => i.grupo === 'Casa').map((i) => i.titulo)).toEqual(['Leite'])
    expect(pesquisar('dentista', itens)[0].destino.pagina).toBe('calendario')
    expect(pesquisar('continente', itens)[0].destino).toEqual({ pagina: 'financas', texto: 'Continente' })
  })
})

describe('paleta', () => {
  const seccoes = [{ nome: 'Dia', destino: { pagina: 'dia' } }, { nome: 'Casa', destino: { pagina: 'compras' } }]

  it('navega com as setas e abre com Enter', async () => {
    const onEscolher = vi.fn()
    render(<Paleta seccoes={seccoes} recolher={async () => []} onEscolher={onEscolher} onFechar={() => {}} />)
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(onEscolher).toHaveBeenCalledWith({ pagina: 'compras' })
  })

  it('procura nos dados carregados e fecha com Escape', async () => {
    const onEscolher = vi.fn()
    const onFechar = vi.fn()
    render(<Paleta seccoes={seccoes} recolher={async () => [item('Detergente')]} onEscolher={onEscolher} onFechar={onFechar} />)
    await userEvent.type(screen.getByRole('combobox'), 'deter')
    expect(await screen.findByRole('option', { name: /Detergente/ })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(onFechar).toHaveBeenCalled()
  })

  it('diz quando não encontra nada', async () => {
    render(<Paleta seccoes={seccoes} recolher={async () => []} onEscolher={() => {}} onFechar={() => {}} />)
    await userEvent.type(screen.getByRole('combobox'), 'xpto')
    expect(await screen.findByText('Não encontrei nada.')).toBeInTheDocument()
  })
})
