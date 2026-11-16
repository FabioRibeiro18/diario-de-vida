import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NutricionistaPage } from './NutricionistaPage'
import { paraReceita, separar, type Dica, type NutricionistaApi } from './nutricionista'

const dica = (p: Partial<Dica> = {}): Dica => ({
  id: 'd1', user_id: 'eu', tipo: 'receita', titulo: 'Puré de brócolos', ingredientes: 'Brócolos\n1 dente de alho',
  texto: 'Cozer e triturar.', enviado_em: '2026-11-11', ordem: 0, receita_id: null, criado_em: '', ...p,
})

function apiMemoria(inicio: Dica[]): NutricionistaApi & { dados: Dica[]; dias: Record<string, string[]> } {
  const api: NutricionistaApi & { dados: Dica[]; dias: Record<string, string[]> } = {
    dados: [...inicio],
    dias: {},
    lerRotina: vi.fn(async (dia) => [...(api.dias[dia] ?? [])]),
    guardarRotina: vi.fn(async (dia, feitos) => { api.dias[dia] = [...feitos] }),
    listar: vi.fn(async () => [...api.dados]),
    adicionarReceita: vi.fn(async (d) => {
      api.dados = api.dados.map((x) => (x.id === d.id ? { ...x, receita_id: 'r-' + d.id } : x))
      return api.dados.find((x) => x.id === d.id)!
    }),
  }
  return api
}

describe('regras das dicas', () => {
  it('separa indicações e receitas pela ordem', () => {
    const { indicacoes, receitas } = separar([
      dica({ id: 'b', tipo: 'indicacao', titulo: 'Sono', ordem: 2 }),
      dica({ id: 'a', tipo: 'indicacao', titulo: 'Rotina', ordem: 1 }),
      dica({ id: 'c' }),
    ])
    expect(indicacoes.map((d) => d.id)).toEqual(['a', 'b'])
    expect(receitas.map((d) => d.id)).toEqual(['c'])
  })

  it('a receita copiada diz de onde veio e vem sem notas', () => {
    const r = paraReceita(dica())
    expect(r.nome).toBe('Puré de brócolos')
    expect(r.ingredientes).toBe('Brócolos\n1 dente de alho')
    expect(r.notas).toMatch(/^Receita da nutricionista \(11 de novembro de 2026\)\.\n\nCozer e triturar\.$/)
    expect(r.nota_dono).toBeNull()
    expect(r.nota_par).toBeNull()
  })
})

describe('página Nutricionista', () => {
  it('mostra indicações e receitas e só adiciona a receita no clique', async () => {
    const api = apiMemoria([dica(), dica({ id: 'i1', tipo: 'indicacao', titulo: 'Rotina diária', ingredientes: '', texto: 'Chá às 10h00.' })])
    render(<NutricionistaPage api={api} hoje="2026-11-16" />)

    const pure = await screen.findByRole('region', { name: 'Puré de brócolos' })
    expect(screen.getByRole('region', { name: 'Rotina diária' })).toHaveTextContent('Chá às 10h00.')
    expect(api.adicionarReceita).not.toHaveBeenCalled()

    await userEvent.click(within(pure).getByRole('button', { name: 'Adicionar Puré de brócolos às Receitas' }))
    expect(api.adicionarReceita).toHaveBeenCalledTimes(1)
    expect(await within(pure).findByText('Já está na página Receitas.')).toBeInTheDocument()
    expect(within(pure).queryByRole('button', { name: /Adicionar/ })).toBeNull()
  })

  it('receita já adicionada não mostra o botão', async () => {
    render(<NutricionistaPage api={apiMemoria([dica({ receita_id: "r1" })])} hoje="2026-11-16" />)
    const pure = await screen.findByRole('region', { name: 'Puré de brócolos' })
    expect(within(pure).queryByRole('button')).toBeNull()
  })

  it('erro ao adicionar avisa e deixa tentar de novo', async () => {
    const api = apiMemoria([dica()])
    api.adicionarReceita = vi.fn(async () => { throw new Error('rede') })
    render(<NutricionistaPage api={api} hoje="2026-11-16" />)
    const pure = await screen.findByRole('region', { name: 'Puré de brócolos' })
    await userEvent.click(within(pure).getByRole('button', { name: /Adicionar/ }))
    expect(await within(pure).findByRole('alert')).toHaveTextContent('Não foi possível adicionar')
    expect(within(pure).getByRole('button', { name: /Adicionar/ })).toBeEnabled()
  })

  it('rotina de hoje: marca, guarda e conta', async () => {
    const api = apiMemoria([
      dica({ id: 't1', tipo: 'rotina', titulo: 'Chá de camomila', texto: '10h00', ordem: 1 }),
      dica({ id: 't2', tipo: 'rotina', titulo: 'Grão', texto: '', ordem: 2 }),
    ])
    api.dias['2026-11-16'] = ['t2']
    render(<NutricionistaPage api={api} hoje="2026-11-16" />)
    const hoje = await screen.findByRole('region', { name: 'Rotina de hoje' })
    expect(await within(hoje).findByText('1 de 2')).toBeInTheDocument()
    await userEvent.click(within(hoje).getByRole('checkbox', { name: /Chá de camomila/ }))
    expect(api.guardarRotina).toHaveBeenLastCalledWith('2026-11-16', ['t2', 't1'])
    expect(within(hoje).getByText('2 de 2')).toBeInTheDocument()
    expect(within(hoje).getByText(/Tudo feito hoje/)).toBeInTheDocument()
  })

  it('se não guardar, desfaz a marca e avisa', async () => {
    const api = apiMemoria([dica({ id: 't1', tipo: 'rotina', titulo: 'Grão', texto: '' })])
    api.guardarRotina = vi.fn(async () => { throw new Error('rede') })
    render(<NutricionistaPage api={api} hoje="2026-11-16" />)
    const hoje = await screen.findByRole('region', { name: 'Rotina de hoje' })
    const caixa = await within(hoje).findByRole('checkbox', { name: /Grão/ })
    await waitFor(() => expect(caixa).toBeEnabled())
    await userEvent.click(caixa)
    expect(await within(hoje).findByRole('alert')).toHaveTextContent('Não foi possível guardar')
    expect(caixa).not.toBeChecked()
  })
})
