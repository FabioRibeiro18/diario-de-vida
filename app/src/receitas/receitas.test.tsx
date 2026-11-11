import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReceitasPage } from './ReceitasPage'
import { SubmenuCasa } from '../compras/SubmenuCasa'
import { partesCasa } from '../compras/partesCasa'
import { etiqueta, filtrar, media, notasDe, ordenar, paraColunas, type Receita, type ReceitasApi } from './receitas'

const receita = (p: Partial<Receita> = {}): Receita => ({
  id: 'r1', user_id: 'eu', nome: 'Bacalhau à Brás', ingredientes: '400 g de bacalhau\n6 ovos', notas: '',
  nota_dono: null, nota_par: null, criado_em: '2026-11-01T20:00:00Z', atualizado_em: '', ...p,
})

/** Api em memória que sobrevive a desmontar a página, como a base de dados. */
function apiMemoria(inicio: Receita[] = []): ReceitasApi & { dados: Receita[] } {
  let n = 0
  const api: ReceitasApi & { dados: Receita[] } = {
    dados: [...inicio],
    listar: vi.fn(async () => [...api.dados]),
    criar: vi.fn(async (c) => {
      const r = receita({ ...c, id: `novo${++n}`, criado_em: `2026-11-08T1${n}:00:00Z` })
      api.dados.push(r)
      return r
    }),
    alterar: vi.fn(async (id, c) => {
      api.dados = api.dados.map((r) => (r.id === id ? { ...r, ...c } : r))
      return api.dados.find((r) => r.id === id)!
    }),
    apagar: vi.fn(async (id) => { api.dados = api.dados.filter((r) => r.id !== id) }),
  }
  return api
}

const nomesCartoes = () => screen.queryAllByRole('region').map((r) => r.getAttribute('aria-label')).filter((n) => n !== 'Nova receita' && !n?.startsWith('Editar'))

afterEach(() => vi.restoreAllMocks())

describe('regras das receitas', () => {
  it('média e etiqueta', () => {
    expect(media({ nota_dono: 4, nota_par: null })).toBe(4)
    expect(media({ nota_dono: null, nota_par: null })).toBeNull()
    expect(etiqueta({ nota_dono: 5, nota_par: null })).toBeNull()
    expect(etiqueta({ nota_dono: 5, nota_par: 4 })).toBe('adorámos')
    expect(etiqueta({ nota_dono: 4, nota_par: 3 })).toBe('gostámos')
    expect(etiqueta({ nota_dono: 3, nota_par: 2 })).toBe('assim-assim')
    expect(etiqueta({ nota_dono: 2, nota_par: 2 })).toBe('não gostámos')
  })

  it('troca as notas para quem não criou a receita', () => {
    const r = receita({ user_id: 'ela', nota_dono: 5, nota_par: 2 })
    expect(notasDe(r, 'eu')).toEqual({ minha: 2, par: 5 })
    expect(paraColunas('ela', 'eu', 2, 5)).toEqual({ nota_dono: 5, nota_par: 2 })
  })

  it('pesquisa por nome ou ingrediente, sem acentos', () => {
    const rs = [receita(), receita({ id: 'r2', nome: 'Arroz de pato', ingredientes: 'pato\narroz' })]
    expect(filtrar(rs, 'bras').map((r) => r.id)).toEqual(['r1'])
    expect(filtrar(rs, 'OVOS').map((r) => r.id)).toEqual(['r1'])
    expect(filtrar(rs, 'arroz').map((r) => r.id)).toEqual(['r2'])
  })

  it('ordena por nota com as sem nota no fim', () => {
    const a = receita({ id: 'a', nome: 'Caril', nota_dono: 3 })
    const b = receita({ id: 'b', nome: 'Açorda', nota_dono: 5, nota_par: 4 })
    const c = receita({ id: 'c', nome: 'Bife', criado_em: '2026-11-05T00:00:00Z' })
    expect(ordenar([a, b, c], 'nota').map((r) => r.id)).toEqual(['b', 'a', 'c'])
    expect(ordenar([a, b, c], 'alfabetica').map((r) => r.id)).toEqual(['b', 'c', 'a'])
    expect(ordenar([a, b, c], 'recentes')[0].id).toBe('c')
  })
})

describe('página Receitas', () => {
  it('mostra o estado vazio', async () => {
    render(<ReceitasPage api={apiMemoria()} uid="eu" />)
    expect(await screen.findByText(/Ainda não há receitas/)).toBeInTheDocument()
  })

  it('cria, edita, apaga e mantém tudo depois de recarregar', async () => {
    const api = apiMemoria()
    const user = userEvent.setup()
    const { unmount } = render(<ReceitasPage api={api} uid="eu" />)
    await screen.findByText(/Ainda não há receitas/)

    // criar, com estrelas escolhidas pelo teclado
    await user.type(screen.getByLabelText('Nome do prato'), 'Arroz de pato')
    await user.type(screen.getByLabelText('Ingredientes (um por linha)'), '1 pato{enter}{enter}300 g de arroz  ')
    await user.type(screen.getByLabelText('Notas'), 'Ficou ótimo')
    const minha = screen.getByRole('group', { name: 'A tua nota' })
    await user.click(within(minha).getByRole('radio', { name: '3 estrelas' }))
    await user.keyboard('{ArrowRight}')
    await user.click(within(screen.getByRole('group', { name: 'Nota do teu par' })).getByRole('radio', { name: '5 estrelas' }))
    await user.click(screen.getByRole('button', { name: 'Guardar receita' }))
    expect(api.criar).toHaveBeenCalledWith({ nome: 'Arroz de pato', ingredientes: '1 pato\n300 g de arroz', notas: 'Ficou ótimo', nota_dono: 4, nota_par: 5 })
    const cartao = await screen.findByRole('region', { name: 'Arroz de pato' })
    expect(within(cartao).getByText('adorámos')).toBeInTheDocument()
    expect(within(cartao).getByText('4,5')).toBeInTheDocument()
    expect(within(cartao).getByRole('img', { name: '4 de 5 estrelas' })).toBeInTheDocument()
    expect(within(cartao).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1 pato', '300 g de arroz'])
    expect(screen.getByLabelText('Nome do prato')).toHaveValue('')

    // editar e limpar a nota do par
    await user.click(within(cartao).getByRole('button', { name: 'Editar Arroz de pato' }))
    expect(screen.getByLabelText('Nome do prato')).toHaveValue('Arroz de pato')
    await user.click(screen.getByRole('button', { name: 'Limpar nota do teu par' }))
    await user.clear(screen.getByLabelText('Nome do prato'))
    await user.type(screen.getByLabelText('Nome do prato'), 'Arroz de pato à antiga')
    await user.click(screen.getByRole('button', { name: 'Guardar alterações' }))
    expect(api.alterar).toHaveBeenCalledWith('novo1', expect.objectContaining({ nome: 'Arroz de pato à antiga', nota_dono: 4, nota_par: null }))
    const editado = await screen.findByRole('region', { name: 'Arroz de pato à antiga' })
    expect(within(editado).queryByText('adorámos')).toBeNull()
    expect(within(editado).getByText('Sem nota')).toBeInTheDocument()

    // recarregar
    unmount()
    render(<ReceitasPage api={api} uid="eu" />)
    expect(await screen.findByRole('region', { name: 'Arroz de pato à antiga' })).toBeInTheDocument()

    // apagar com confirmação: primeiro recusa, depois aceita
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await user.click(screen.getByRole('button', { name: 'Apagar Arroz de pato à antiga' }))
    expect(api.apagar).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Apagar Arroz de pato à antiga' }))
    expect(confirmar).toHaveBeenCalledTimes(2)
    expect(await screen.findByText(/Ainda não há receitas/)).toBeInTheDocument()
  })

  it('cancelar a edição volta ao formulário vazio', async () => {
    const user = userEvent.setup()
    render(<ReceitasPage api={apiMemoria([receita({ nota_dono: 3 })])} uid="eu" />)
    await user.click(await screen.findByRole('button', { name: 'Editar Bacalhau à Brás' }))
    expect(screen.getByLabelText('Nome do prato')).toHaveValue('Bacalhau à Brás')
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByLabelText('Nome do prato')).toHaveValue('')
    expect(screen.getByLabelText('Ingredientes (um por linha)')).toHaveValue('')
    expect(within(screen.getByRole('group', { name: 'A tua nota' })).getByRole('radio', { name: '3 estrelas' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Guardar receita' })).toBeInTheDocument()
  })

  it('pesquisa e ordena', async () => {
    const user = userEvent.setup()
    render(<ReceitasPage uid="eu" api={apiMemoria([
      receita({ id: 'a', nome: 'Caril', ingredientes: 'frango', nota_dono: 3, criado_em: '2026-11-03T00:00:00Z' }),
      receita({ id: 'b', nome: 'Açorda', ingredientes: 'pão\nalho', nota_dono: 5, nota_par: 4, criado_em: '2026-11-01T00:00:00Z' }),
      receita({ id: 'c', nome: 'Bife', ingredientes: 'alho', criado_em: '2026-11-05T00:00:00Z' }),
    ])} />)
    await screen.findByRole('region', { name: 'Caril' })
    expect(nomesCartoes()).toEqual(['Bife', 'Caril', 'Açorda'])
    await user.selectOptions(screen.getByLabelText('Ordenar por'), 'Melhor nota')
    expect(nomesCartoes()).toEqual(['Açorda', 'Caril', 'Bife'])
    await user.selectOptions(screen.getByLabelText('Ordenar por'), 'Ordem alfabética')
    expect(nomesCartoes()).toEqual(['Açorda', 'Bife', 'Caril'])
    await user.type(screen.getByLabelText('Pesquisar'), 'alho')
    expect(nomesCartoes()).toEqual(['Açorda', 'Bife'])
    await user.clear(screen.getByLabelText('Pesquisar'))
    await user.type(screen.getByLabelText('Pesquisar'), 'lasanha')
    expect(nomesCartoes()).toEqual([])
    expect(screen.getByText(/Nenhuma receita com "lasanha"/)).toBeInTheDocument()
  })

  it('mostra as notas trocadas numa receita do par e o texto como texto', async () => {
    const perigoso = '<img src=x onerror="alert(1)">'
    const { container } = render(<ReceitasPage uid="eu" api={apiMemoria([receita({ user_id: 'ela', nome: perigoso, notas: perigoso, nota_dono: 5, nota_par: 2 })])} />)
    const cartao = await screen.findByRole('region', { name: perigoso })
    expect(container.querySelector('img')).toBeNull()
    expect(within(cartao).getByText(perigoso, { selector: 'p' })).toBeInTheDocument()
    expect(within(cartao).getByText(/registada pelo teu par/)).toBeInTheDocument()
    const [minha, par] = within(cartao).getAllByRole('img')
    expect(minha).toHaveAccessibleName('2 de 5 estrelas')
    expect(par).toHaveAccessibleName('5 de 5 estrelas')
  })
})

describe('submenu da Casa', () => {
  it('lista todas as partes, com Receitas, e abre a escolhida', async () => {
    const partes = partesCasa({ receitas: true, partilha: true })
    expect(partes.map((p) => p.nome)).toEqual(['Lista de compras', 'Despensa', 'Ementa', 'Receitas', 'Não gostamos', 'Lojas', 'Partilha'])
    expect(partesCasa({ receitas: false, partilha: false }).map((p) => p.id)).toEqual(['lista', 'despensa', 'ementa', 'evitar', 'lojas'])
    const escolher = vi.fn()
    render(<SubmenuCasa parte="lista" partes={partes} onEscolher={escolher} />)
    expect(screen.getByRole('button', { name: 'Lista de compras' })).toHaveAttribute('aria-current', 'page')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Receitas' }))
    expect(escolher).toHaveBeenCalledWith('receitas')
  })
})
