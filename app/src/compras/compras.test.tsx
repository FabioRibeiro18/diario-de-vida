import { juntarListas } from './juntar'
import { registarGasto } from '../ia/gastosChat'
import { comHistorico, notaDoPreco } from './precos'
import { PartilhaPainel } from './PartilhaPainel'
import { folhaDeProdutos, lerFolhaCsv, lerFolhaXlsx, produtosDaFolha } from './excel'
import { strToU8, zipSync } from 'fflate'
import { ConflitoGravacao, adicionarLoja, definirLojaProduto, importarProdutos, lojasAtivas, nomeDaLoja, removerLoja, renomearLoja, adicionarDespensa, definirLink, produtosConhecidos, definirMinimo, definirQuantidade, estaAAcabar, estaNaLista, marcarDespensa, porComprar } from './lista'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ComprasPage } from './ComprasPage'
import { FILTRO_VAZIO, SEM_LOJA, passaFiltro } from './FiltroProdutos'
import { estimarPrecos, guardarPrecos, lerEmFalta, lerPrecoDaPagina, lerPrecos, lerProduto, lojaDoLink, precoDeclarado, validarLink, valoresEmEuros } from './precos'
import {
  importarLinhas,
  lerTextoLista,
  produtosHabituais,
  removerItem,
  LISTA_VAZIA,
  adicionarItem,
  adivinharCategoria,
  alternarItem,
  criarListaStore,
  formatarEuros,
  lerValor,
  mesDe,
  registarCompra,
  textoDaLista,
  trazerDoMesAnterior,
  validarLista,
  type Lista,
  type RemoteLista,
} from './lista'

const M = '2026-11'
const novo = { id: 'n1', agora: 5 }

function memoria() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('regras da lista', () => {
  it('adivinha a categoria como a app antiga', () => {
    expect(adivinharCategoria('Pão de forma')).toBe('padaria')
    expect(adivinharCategoria('Pizza congelada')).toBe('congelados')
    expect(adivinharCategoria('MAÇÃS')).toBe('frescos')
    expect(adivinharCategoria('Parafusos')).toBe('outros')
  })

  it('lê valores em vários formatos', () => {
    expect(lerValor('12,50')).toBe(1250)
    expect(lerValor('12.50')).toBe(1250)
    expect(lerValor('1.234,56')).toBe(123456)
    expect(lerValor('12 €')).toBe(1200)
    for (const v of ['', 'abc', '0', '-5', '12,555', '200000']) expect(lerValor(v)).toBeNull()
  })

  it('formata em euros', () => {
    expect(formatarEuros(1250).replace(/\s/g, ' ')).toBe('12,50 €')
  })

  it('não duplica itens por comprar, ignorando acentos, e completa a quantidade', () => {
    const a = adicionarItem(LISTA_VAZIA, M, ' Maçã ', '', 'auto', novo).lista
    const r = adicionarItem(a, M, 'maca', '2 kg', 'auto', { id: 'n2', agora: 6 })
    expect(r.repetido).toBe('Maçã')
    expect(mesDe(r.lista, M).items).toHaveLength(1)
    expect(mesDe(r.lista, M).items[0].qty).toBe('2 kg')
  })

  it('volta a adicionar um item já comprado', () => {
    const a = adicionarItem(LISTA_VAZIA, M, 'Leite', '', 'auto', novo).lista
    const b = alternarItem(a, M, 'n1', 9)
    expect(adicionarItem(b, M, 'leite', '', 'auto', { id: 'n2', agora: 10 }).repetido).toBeNull()
  })

  it('traz do mês anterior só o que falta e sem duplicar', () => {
    let l = adicionarItem(LISTA_VAZIA, '2026-10', 'Leite', '', 'auto', novo).lista
    l = adicionarItem(l, '2026-10', 'Ovos', '', 'auto', { id: 'n2', agora: 1 }).lista
    l = alternarItem(l, '2026-10', 'n2', 2)
    l = adicionarItem(l, M, 'Arroz', '', 'auto', { id: 'n3', agora: 3 }).lista
    const r = trazerDoMesAnterior(l, M, '2026-10', () => 'n4', 4)
    expect(r.trazidos).toBe(1)
    expect(mesDe(r.lista, M).items.map((x) => x.name)).toEqual(['Arroz', 'Leite'])
    expect(trazerDoMesAnterior(r.lista, M, '2026-10', () => 'n5', 5).trazidos).toBe(0)
  })

  it('regista a compra e retira os comprados só se pedido', () => {
    let l = adicionarItem(LISTA_VAZIA, M, 'Leite', '', 'auto', novo).lista
    l = alternarItem(l, M, 'n1', 2)
    const dados = { date: '2026-11-05', amount: 1250, store: 'normal', note: ' a  b ', removerComprados: false }
    const sem = registarCompra(l, M, dados, { id: 'c', agora: 3 })
    expect(mesDe(sem, M).items).toHaveLength(1)
    expect(mesDe(sem, M).buys[0].note).toBe('a b')
    expect(mesDe(registarCompra(l, M, { ...dados, removerComprados: true }, { id: 'c', agora: 3 }), M).items).toHaveLength(0)
  })

  it('cria o texto só com o que falta, por categoria', () => {
    let l = adicionarItem(LISTA_VAZIA, M, 'Leite', '2', 'auto', novo).lista
    l = adicionarItem(l, M, 'Pão', '', 'auto', { id: 'n2', agora: 1 }).lista
    l = alternarItem(l, M, 'n2', 2)
    const t = textoDaLista(mesDe(l, M), 'novembro')
    expect(t).toContain('• Leite (2)')
    expect(t).not.toContain('Pão')
    expect(textoDaLista({ items: [], buys: [] }, 'x')).toBe('')
  })

  it('rejeita dados inválidos', () => {
    expect(validarLista(null)).toBeNull()
    expect(validarLista({})).toBeNull()
    const r = validarLista({ months: { lixo: {}, [M]: { items: [{ name: 'A', id: '1' }, { nome: 'x' }], buys: [{ id: 'b', amount: 0 }] } }, updatedAt: 3 })
    expect(Object.keys(r!.months)).toEqual([M])
    expect(r!.months[M].items).toHaveLength(1)
    expect(r!.months[M].buys).toHaveLength(0)
  })
})

describe('criarListaStore', () => {
  function remoto(inicial: Lista | null = null) {
    const s = { dados: inicial as Lista | null, offline: false }
    const r: RemoteLista = {
      ler: vi.fn(async () => {
        if (s.offline) throw new Error('Failed to fetch')
        return s.dados
      }),
      gravar: vi.fn(async (l: Lista) => {
        if (s.offline) throw new Error('Failed to fetch')
        s.dados = l
      }),
    }
    return { s, r }
  }

  it('grava na conta e fica guardada', async () => {
    const { s, r } = remoto()
    const st = criarListaStore(r, memoria(), 'u', () => 100)
    st.alterar((l) => adicionarItem(l, M, 'Leite', '', 'auto', novo).lista)
    await waitFor(() => expect(st.estado()).toBe('guardada'))
    expect(s.dados?.updatedAt).toBe(100)
  })

  it('adota a versão mais recente da nuvem', async () => {
    const remota = adicionarItem({ ...LISTA_VAZIA, updatedAt: 50 }, M, 'Nuvem', '', 'auto', novo).lista
    const { r } = remoto({ ...remota, updatedAt: 50 })
    const st = criarListaStore(r, memoria(), 'u', () => 10)
    await st.carregar()
    expect(mesDe(st.obter(), M).items[0].name).toBe('Nuvem')
    expect(r.gravar).not.toHaveBeenCalled()
  })

  it('sem rede mantém a alteração e envia ao voltar, mesmo depois de reabrir', async () => {
    const { s, r } = remoto()
    const mem = memoria()
    s.offline = true
    const a = criarListaStore(r, mem, 'u', () => 100)
    a.alterar((l) => adicionarItem(l, M, 'Leite', '', 'auto', novo).lista)
    await waitFor(() => expect(a.estado()).toBe('porEnviar'))
    s.offline = false
    const b = criarListaStore(r, mem, 'u', () => 200)
    expect(mesDe(b.obter(), M).items).toHaveLength(1)
    await b.carregar()
    expect(b.estado()).toBe('guardada')
    expect(mesDe(s.dados!, M).items).toHaveLength(1)
  })

  it('não mistura contas', () => {
    const { r } = remoto()
    const mem = memoria()
    criarListaStore(r, mem, 'a').alterar((l) => adicionarItem(l, M, 'Leite', '', 'auto', novo).lista)
    expect(criarListaStore(r, mem, 'b').obter().months).toEqual({})
  })
})

const PAGINA = '<script type="application/ld+json">{"@type":"Product","name":"Leite","offers":{"price":"0.95","priceCurrency":"EUR"}}</script><p>2,00 €</p>'

describe('ComprasPage', () => {
  function montar() {
    const dados: { v: Lista | null } = { v: null }
    const store = criarListaStore({ ler: async () => dados.v, gravar: async (l) => { dados.v = l } }, memoria(), 'u')
    const copiar = vi.fn(async () => {})
    const guardarFicheiro = vi.fn()
    const pedirLocal = vi.fn().mockRejectedValue(new Error('sem modelo'))
    const lerPagina = vi.fn().mockResolvedValue(PAGINA)
    render(<ComprasPage store={store} hoje="2026-11-05" copiar={copiar} guardarFicheiro={guardarFicheiro} uid="u" armazem={memoria()} pedirLocal={pedirLocal} lerPagina={lerPagina} />)
    return { user: userEvent.setup(), copiar, store, guardarFicheiro, pedirLocal, lerPagina }
  }

  it('ao baixar até ao mínimo no ecrã, vai para a lista', async () => {
    const { user, store } = montar()
    await user.click(screen.getByRole('button', { name: 'Despensa' }))
    await user.type(screen.getByRole('textbox', { name: 'Produto da despensa' }), 'Papel')
    await user.type(screen.getByRole('textbox', { name: 'Quantidade em casa' }), '2')
    await user.type(screen.getByRole('textbox', { name: 'Mínimo' }), '1{Enter}')
    expect(screen.queryByText('Na lista de compras')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Menos um de Papel' }))
    expect(screen.getByText('Na lista de compras')).toBeInTheDocument()
    expect(screen.getByText('A acabar')).toBeInTheDocument()
    expect(store.obter().months['2026-11'].items[0].name).toBe('Papel')
  })

  it('procura na despensa e na lista por loja e por tipo', async () => {
    const { user, store } = montar()
    store.alterar((l) => {
      let r = adicionarDespensa(l, 'Arroz', 'mercearia', { id: 'd1', agora: 1 }).lista
      r = adicionarDespensa(r, 'Champô', 'higiene', { id: 'd2', agora: 2 }).lista
      r = definirLojaProduto(r, 'Arroz', 'Lidl')
      r = adicionarItem(r, '2026-11', 'Leite', '', 'frescos', { id: 'i1', agora: 3 }, 'Continente').lista
      return adicionarItem(r, '2026-11', 'Pão', '', 'padaria', { id: 'i2', agora: 4 }, 'Lidl').lista
    })
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Filtrar a lista de compras por loja' }), 'Lidl')
    expect(screen.getByText('Pão')).toBeInTheDocument()
    expect(screen.queryByText('Leite')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Limpar' }))
    await user.type(screen.getByRole('searchbox', { name: 'Procurar produto na lista de compras' }), 'frescos')
    expect(screen.getByText('Leite')).toBeInTheDocument()
    expect(screen.queryByText('Pão')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Despensa' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filtrar a despensa por tipo' }), 'higiene')
    expect(screen.getByRole('checkbox', { name: 'Tenho Champô' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Tenho Arroz' })).toBeNull()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filtrar a despensa por tipo' }), '')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filtrar a despensa por loja' }), 'Lidl')
    expect(screen.getByRole('checkbox', { name: 'Tenho Arroz' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Tenho Champô' })).toBeNull()
  })

  it('o preço define-se na despensa e a lista lê-o de lá', async () => {
    const { user, store } = montar()
    await user.click(screen.getByRole('button', { name: 'Despensa' }))
    await user.type(screen.getByRole('textbox', { name: 'Produto da despensa' }), 'Leite{Enter}')
    await user.click(screen.getByRole('button', { name: 'Definir preço de Leite' }))
    await user.type(screen.getByRole('textbox', { name: 'Preço de Leite' }), '1,20{Enter}')
    expect(screen.getByText(/1,20.*escrito por ti/)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Tenho Leite' }))
    expect(store.obter().months['2026-11'].items[0].name).toBe('Leite')
    await user.click(screen.getByRole('button', { name: 'Lista de compras' }))
    const linhaLista = screen.getByRole('button', { name: 'Remover Leite' }).closest('li')
    expect(linhaLista?.textContent).toMatch(/1,20.*escrito por ti/)
    expect(screen.queryByRole('button', { name: 'Definir preço de Leite' })).toBeNull()
  })

  it('carregar um CSV preenche a despensa e Anular repõe tudo', async () => {
    const { user, store } = montar()
    await user.click(screen.getByRole('button', { name: 'Despensa' }))
    const ficheiro = new File(['Produto;Quantidade;Unidade;Mínimo;Loja;Preço\nArroz;3;kg;1;Lidl;1,20\nSal;0;;;;'], 'p.csv', { type: 'text/csv' })
    await user.upload(screen.getByLabelText('Carregar de Excel'), ficheiro)
    expect(await screen.findByText(/2 produtos novos, 0 atualizados, 1 foi para a lista/)).toBeInTheDocument()
    expect(store.obter().despensa?.[0]).toMatchObject({ name: 'Arroz', qtd: 3, minimo: 1, unidade: 'kg' })
    expect(folhaDeProdutos(store.obter(), () => null)).toContain('Arroz;3;1;kg;')
    expect(screen.getByRole('combobox', { name: 'Loja de Arroz' })).toHaveValue('Lidl')
    await user.click(screen.getByRole('button', { name: 'Anular' }))
    expect(store.obter().despensa ?? []).toEqual([])
    expect(screen.queryByRole('combobox', { name: 'Loja de Arroz' })).toBeNull()
  })

  it('a loja de cada produto escolhe-se na despensa, ao adicionar e na linha', async () => {
    const { user, store } = montar()
    await user.click(screen.getByRole('button', { name: 'Despensa' }))
    await user.type(screen.getByRole('textbox', { name: 'Produto da despensa' }), 'Arroz')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Loja onde se compra' }), 'Continente')
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(screen.getByRole('combobox', { name: 'Loja de Arroz' })).toHaveValue('Continente')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Loja de Arroz' }), 'Mercadona')
    expect(store.obter().produtos?.find((p) => p.name === 'Arroz')?.store).toBe('Mercadona')
    expect(screen.getByRole('combobox', { name: 'Loja onde se compra' })).toHaveValue('')
  })

  it('cada produto da despensa tem a sua unidade', async () => {
    const { user, store } = montar()
    await user.click(screen.getByRole('button', { name: 'Despensa' }))
    await user.type(screen.getByRole('textbox', { name: 'Produto da despensa' }), 'Arroz')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unidade' }), 'kg')
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(store.obter().despensa?.[0].unidade).toBe('kg')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unidade de Arroz' }), 'pacote')
    expect(store.obter().despensa?.[0].unidade).toBe('pacote')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unidade de Arroz' }), '')
    expect(store.obter().despensa?.[0]).not.toHaveProperty('unidade')
  })

  it('um ficheiro errado explica o problema e não muda nada', async () => {
    const { user, store } = montar()
    await user.click(screen.getByRole('button', { name: 'Despensa' }))
    await user.upload(screen.getByLabelText('Carregar de Excel'), new File(['Coisa;Outra\n1;2'], 'p.csv'))
    expect(await screen.findByText(/coluna «Produto»/)).toBeInTheDocument()
    expect(store.obter().despensa).toBeUndefined()
  })

  it('as lojas configuradas aparecem ao registar uma compra', async () => {
    const { user } = montar()
    await user.click(screen.getByRole('button', { name: 'Lojas' }))
    await user.type(screen.getByRole('textbox', { name: 'Nova loja' }), 'Lidl{Enter}')
    await user.click(screen.getByRole('button', { name: 'Lista de compras' }))
    expect(screen.getByRole('option', { name: 'Lidl' })).toBeInTheDocument()
  })

  it('ir às compras: marca, conclui com o total e regista a compra', async () => {
    const { user, store } = montar()
    await user.type(screen.getByLabelText('Item'), 'Leite{Enter}')
    await user.click(screen.getByRole('button', { name: 'Ir às compras' }))
    expect(screen.queryByRole('textbox', { name: 'Total do talão' })).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: 'Leite' }))
    await user.type(screen.getByRole('textbox', { name: 'Total do talão' }), 'abc{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent(/total do talão/)
    await user.clear(screen.getByRole('textbox', { name: 'Total do talão' }))
    await user.type(screen.getByRole('textbox', { name: 'Total do talão' }), '12,50{Enter}')
    const mes = store.obter().months['2026-11']
    expect(mes.buys[0].amount).toBe(1250)
    expect(mes.items).toEqual([])
    expect(store.obter().despensa?.[0]).toMatchObject({ name: 'Leite', tem: true })
    expect(screen.getByText(/Compra registada/)).toBeInTheDocument()
  })

  it('na despensa, o que acaba vai para a lista e Anular repõe', async () => {
    const { user, store } = montar()
    await user.click(screen.getByRole('button', { name: 'Despensa' }))
    await user.type(screen.getByRole('textbox', { name: 'Produto da despensa' }), 'Leite{Enter}')
    await user.click(screen.getByRole('checkbox', { name: 'Tenho Leite' }))
    expect(screen.getByText('Na lista de compras')).toBeInTheDocument()
    expect(store.obter().months['2026-11'].items[0].name).toBe('Leite')
    await user.click(screen.getByRole('button', { name: 'Anular' }))
    expect(store.obter().despensa?.[0].tem).toBe(true)
    expect(store.obter().months['2026-11']).toBeUndefined()
  })

  it('oferece os produtos habituais, com loja, e volta a usá-los', async () => {
    const { user } = montar()
    await user.type(screen.getByRole('combobox', { name: 'Item' }), 'Leite')
    await user.type(screen.getByRole('combobox', { name: 'Loja do produto' }), 'Lidl{Enter}')
    expect(screen.getByText('Lidl', { selector: 'small' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remover Leite' }))
    await user.click(screen.getByRole('button', { name: 'Adicionar Leite' }))
    expect(screen.getByText('Leite', { exact: false, selector: 'label' })).toBeInTheDocument()
    expect(screen.getByText('Lidl', { selector: 'small' })).toBeInTheDocument()
  })

  it('guarda o link, lê o preço da loja e recusa a Amazon', async () => {
    const { user, store, lerPagina } = montar()
    await user.type(screen.getByRole('combobox', { name: 'Item' }), 'Leite{Enter}')
    await user.click(screen.getByRole('button', { name: 'Definir preço de Leite' }))
    await user.type(screen.getByRole('textbox', { name: 'Link de Leite' }), 'https://www.amazon.es/dp/X')
    await user.click(screen.getByRole('button', { name: 'Guardar e ler' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Amazon')
    expect(lerPagina).not.toHaveBeenCalled()
    await user.clear(screen.getByRole('textbox', { name: 'Link de Leite' }))
    await user.type(screen.getByRole('textbox', { name: 'Link de Leite' }), 'https://www.continente.pt/produto/leite-1.html')
    await user.click(screen.getByRole('button', { name: 'Guardar e ler' }))
    expect(await screen.findByText(/0,95.*Continente.*5\/11/)).toBeInTheDocument()
    expect(store.obter().produtos?.[0].link).toContain('continente.pt')
  })

  it('o preço escrito à mão fica identificado', async () => {
    const { user } = montar()
    await user.type(screen.getByRole('combobox', { name: 'Item' }), 'Leite{Enter}')
    await user.click(screen.getByRole('button', { name: 'Definir preço de Leite' }))
    await user.type(screen.getByRole('textbox', { name: 'Preço de Leite' }), '1,20')
    await user.click(screen.getByRole('button', { name: 'Guardar preço' }))
    expect(await screen.findByText(/1,20.*escrito por ti/)).toBeInTheDocument()
  })

  it('exporta para ficheiro e adiciona uma lista colada, com anular', async () => {
    const { user, guardarFicheiro } = montar()
    await user.click(screen.getByRole('button', { name: 'Adicionar uma lista' }))
    await user.type(screen.getByRole('textbox', { name: /Cola a lista/ }), 'Arroz, Massa')
    await user.click(screen.getByRole('button', { name: 'Adicionar à lista' }))
    expect(await screen.findByText('2 produtos adicionados')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Exportar lista' }))
    expect(guardarFicheiro.mock.calls[0][1]).toContain('• Arroz')
    expect(guardarFicheiro.mock.calls[0][0]).toBe('lista-de-compras-2026-11.txt')
  })

  it('adiciona, marca, remove e anula', async () => {
    const { user } = montar()
    await user.type(screen.getByRole('combobox', { name: 'Item' }), 'Leite{Enter}')
    expect(await screen.findByRole('heading', { name: 'Frescos' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remover Leite' }))
    expect(screen.getByText('Nada por comprar neste mês.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Anular' }))
    await user.click(await screen.findByRole('checkbox', { name: /Leite/ }))
    expect(screen.getByText('Comprados (1)')).toBeInTheDocument()
  })

  it('regista compra, valida o valor e copia a lista', async () => {
    const { user, copiar } = montar()
    await user.click(screen.getByRole('button', { name: 'Registar compra' }))
    expect(screen.getByRole('alert')).toHaveTextContent('12,50')
    await user.type(screen.getByLabelText('Valor (€)'), '12,50')
    await user.click(screen.getByRole('button', { name: 'Registar compra' }))
    expect(await screen.findByText(/Compra registada/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copiar lista' }))
    expect(screen.getByText('Não há nada por comprar para copiar.')).toBeInTheDocument()
    await user.type(screen.getByRole('combobox', { name: 'Item' }), 'Pão{Enter}')
    await user.click(screen.getByRole('button', { name: 'Copiar lista' }))
    await waitFor(() => expect(copiar).toHaveBeenCalled())
  })
})

describe('produtos, loja e listas de fora', () => {
  const novo = () => ({ id: crypto.randomUUID(), agora: 1 })

  it('lembra produtos mesmo depois de retirados da lista, com a loja', () => {
    let l = adicionarItem(LISTA_VAZIA, '2026-11', 'Leite', '2', 'auto', novo(), 'Continente').lista
    l = removerItem(l, '2026-11', mesDe(l, '2026-11').items[0].id)
    expect(mesDe(l, '2026-11').items).toEqual([])
    expect(produtosHabituais(l, '2026-11').map((p) => p.name)).toEqual(['Leite'])
    const de_novo = adicionarItem(l, '2026-12', 'leite', '', 'auto', novo()).lista
    expect(mesDe(de_novo, '2026-12').items[0]).toMatchObject({ store: 'Continente', qty: '2', cat: 'frescos' })
    expect(produtosHabituais(de_novo, '2026-12')).toEqual([])
    expect(validarLista(JSON.parse(JSON.stringify(de_novo)))?.produtos?.[0].vezes).toBe(2)
  })

  it('o texto exportado volta a entrar igual', () => {
    let l = adicionarItem(LISTA_VAZIA, '2026-11', 'Leite', '2', 'frescos', novo(), 'Continente').lista
    l = adicionarItem(l, '2026-11', 'Arroz', '', 'mercearia', novo()).lista
    const texto = textoDaLista(mesDe(l, '2026-11'), 'novembro')
    expect(texto).toContain('• Leite (2) · Continente')
    expect(lerTextoLista(texto)).toEqual([
      { nome: 'Leite', qty: '2', loja: 'Continente', cat: 'frescos' },
      { nome: 'Arroz', qty: '', loja: '', cat: 'mercearia' },
    ])
  })

  it('aceita listas escritas à mão', () => {
    expect(lerTextoLista('arroz, massa\n- atum, em lata\n1. Ovos (12)\n\n').map((x) => x.nome)).toEqual(['arroz', 'massa', 'atum, em lata', 'Ovos'])
    const r = importarLinhas(adicionarItem(LISTA_VAZIA, 'm', 'Arroz', '', 'auto', novo()).lista, 'm', lerTextoLista('arroz\nmassa'), novo)
    expect(r).toMatchObject({ adicionados: 1, repetidos: 1 })
  })
})

describe('estimativa de preços', () => {
  const produtos = [{ name: 'Leite', qty: '', cat: 'frescos', store: 'Continente', vezes: 1, at: 1 }, { name: 'Ovos', qty: '', cat: 'frescos', store: '', vezes: 1, at: 1 }]

  it('aceita só valores razoáveis e não envia mais do que nomes e lojas', async () => {
    const pedir = vi.fn().mockResolvedValue('{"precos":[{"i":0,"euros":0.95},{"i":1,"euros":9999},{"i":7,"euros":1}]}')
    const r = await estimarPrecos(produtos, '2026-11', pedir)
    expect(r).toEqual({ mes: '2026-11', porProduto: { leite: 95 } })
    expect(pedir.mock.calls[0][0].userPrompt).toBe('0: Leite (Continente)\n1: Ovos')
  })

  it('pede uma vez por mês e continua a funcionar sem modelo', async () => {
    const m = new Map<string, string>()
    const armazem = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
    guardarPrecos(armazem, 'u', { mes: '2026-11', porProduto: { leite: 95 } })
    expect(lerPrecos(armazem, 'u').porProduto.leite).toBe(95)
    await expect(estimarPrecos(produtos, '2026-11', vi.fn().mockRejectedValue(new Error('x')))).rejects.toThrow()
    expect(lerPrecos(armazem, 'u').mes).toBe('2026-11')
    expect(lerPrecos({ getItem: () => 'lixo', setItem: () => {} }, 'u')).toEqual({ mes: '', porProduto: {} })
  })
})

describe('preço lido da página', () => {
  const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`

  it('usa o preço que a loja declara, em várias formas', () => {
    expect(precoDeclarado(ld({ '@type': 'Product', offers: { price: 1.5 } }))).toBe(150)
    expect(precoDeclarado(ld({ '@graph': [{ '@type': 'WebSite' }, { '@type': 'Product', offers: [{ price: '1,39' }] }] }))).toBe(139)
    expect(precoDeclarado(ld({ '@type': 'Product', offers: { lowPrice: '2.00' } }))).toBe(200)
    expect(precoDeclarado('<meta property="product:price:amount" content="1.5" />')).toBe(150)
    expect(precoDeclarado('<span itemprop="price" content="1.15"></span>')).toBe(115)
  })

  it('ignora valores absurdos, blocos inválidos e outras coisas', () => {
    expect(precoDeclarado(ld({ '@type': 'Product', offers: { price: 99999 } }))).toBeNull()
    expect(precoDeclarado('<script type="application/ld+json">{lixo</script>')).toBeNull()
    expect(precoDeclarado(ld({ '@type': 'WebSite' }))).toBeNull()
  })

  it('não confunde preço por medida nem notas', () => {
    expect(valoresEmEuros('<b>2,35 €</b> 1,50&nbsp;&euro; 3,00 € / 100 ML 4.74 - 47 avaliações')).toEqual([235, 150])
  })

  it('o modelo só escolhe entre os valores da página', async () => {
    const html = '<p>2,35 € (-36%) 1,50 €</p>'
    const pedir = vi.fn().mockResolvedValue('{"i":1}')
    expect(await lerPrecoDaPagina(html, 'Rexona', pedir)).toEqual({ centimos: 150, origem: 'modelo' })
    expect(pedir.mock.calls[0][0].userPrompt).toContain('Produto: Rexona')
    for (const resposta of ['{"i":9}', '{"i":null}', 'lixo']) expect(await lerPrecoDaPagina(html, 'R', vi.fn().mockResolvedValue(resposta))).toBeNull()
    expect(await lerPrecoDaPagina(html, 'R', vi.fn().mockRejectedValue(new Error('x')))).toBeNull()
    const semValores = vi.fn()
    expect(await lerPrecoDaPagina('<p>sem preço</p>', 'R', semValores)).toBeNull()
    expect(semValores).not.toHaveBeenCalled()
  })

  it('o preço declarado não gasta o modelo', async () => {
    const pedir = vi.fn()
    expect(await lerPrecoDaPagina(ld({ '@type': 'Product', offers: { price: 1 } }), 'R', pedir)).toEqual({ centimos: 100, origem: 'loja' })
    expect(pedir).not.toHaveBeenCalled()
  })

  it('valida o link e dá o nome da loja', () => {
    expect(validarLink(' https://www.continente.pt/a.html ')).toEqual({ link: 'https://www.continente.pt/a.html' })
    for (const mau of ['leite', 'http://site.pt/a', 'https://www.amazon.es/dp/X']) expect(validarLink(mau)).toHaveProperty('erro')
    expect(lojaDoLink('https://www.continente.pt/a')).toBe('Continente')
    expect(lojaDoLink('https://pt.primor.eu/a')).toBe('Primor')
    expect(lojaDoLink('https://www.outra.pt/a')).toBe('outra.pt')
  })

  it('lê no máximo uma vez por mês e uma recusa não vira preço', async () => {
    const lerPagina = vi.fn().mockResolvedValue('<p>nada</p>')
    const lidos: Record<string, unknown> = {}
    const aoLer = vi.fn((n: string, p: unknown) => { lidos[n.toLowerCase()] = p })
    const produtos = [{ nome: 'A', link: 'https://site.pt/a' }, { nome: 'B', link: 'https://site.pt/b' }]
    await lerEmFalta(produtos, { a: { centimos: 100, origem: 'loja', loja: 'x', data: '2026-11-01', mes: '2026-11' } }, '2026-11', '2026-11-05', lerPagina, vi.fn(), aoLer, 0)
    expect(lerPagina.mock.calls).toEqual([['https://site.pt/b']])
    expect(aoLer.mock.calls[0][1]).toMatchObject({ centimos: null, mes: '2026-11', data: '2026-11-05' })
    const recusa = await lerProduto(produtos[0], '2026-11', '2026-11-05', vi.fn().mockRejectedValue(new Error('403')), vi.fn())
    expect(recusa).toMatchObject({ centimos: null })
  })
})

describe('despensa', () => {
  const n = { id: 'n', agora: 5 }
  const base = adicionarDespensa(LISTA_VAZIA, 'Leite', 'auto', { id: 'd1', agora: 1 }).lista

  it('não repete produtos e adivinha a categoria', () => {
    const r = adicionarDespensa(base, ' leite ', 'auto', n)
    expect(r.repetido).toBe('Leite')
    expect(base.despensa?.[0]).toMatchObject({ name: 'Leite', cat: 'frescos', tem: true })
  })

  it('o que acaba vai para a lista do mês e, se voltar a haver, sai dela', () => {
    const acabou = marcarDespensa(base, 'd1', false, '2026-11', n)
    expect(acabou.despensa?.[0].tem).toBe(false)
    expect(estaNaLista(acabou, '2026-11', 'leite')).toBe(true)
    const voltou = marcarDespensa(acabou, 'd1', true, '2026-11', { id: 'x', agora: 6 })
    expect(voltou.despensa?.[0].tem).toBe(true)
    expect(estaNaLista(voltou, '2026-11', 'Leite')).toBe(false)
  })

  it('o que se compra passa a estar em casa, e desmarcar volta atrás', () => {
    const acabou = marcarDespensa(base, 'd1', false, '2026-11', n)
    const comprado = alternarItem(acabou, '2026-11', 'n', 9)
    expect(comprado.despensa?.[0].tem).toBe(true)
    expect(alternarItem(comprado, '2026-11', 'n', 10).despensa?.[0].tem).toBe(false)
  })

  it('o que se compra e não estava na despensa entra nela', () => {
    const r = adicionarItem(LISTA_VAZIA, '2026-11', 'Arroz', '', 'auto', n)
    const comprado = alternarItem(r.lista, '2026-11', 'n', 9)
    expect(comprado.despensa).toEqual([{ id: 'd-n', name: 'Arroz', cat: 'mercearia', tem: true, at: 9 }])
  })

  it('a despensa sobrevive a guardar e voltar a ler', () => {
    expect(validarLista(JSON.parse(JSON.stringify(base)))?.despensa?.[0].name).toBe('Leite')
  })
})

describe('quantidades da despensa', () => {
  const CH = '2026-11'
  const n = (id = 'n') => ({ id, agora: new Date(2026, 10, 6).getTime() })
  const base = adicionarDespensa(LISTA_VAZIA, 'Papel', 'casa', { id: 'd', agora: new Date(2026, 10, 6).getTime() }, true, { qtd: 4, minimo: 2 }).lista
  const item = (l: typeof base) => l.despensa![0]

  it('acima do mínimo não vai para a lista', () => {
    const r = definirQuantidade(base, 'd', 3, CH, n())
    expect(r.foiParaLista).toBe(false)
    expect(estaNaLista(r.lista, CH, 'Papel')).toBe(false)
    expect(estaAAcabar(item(r.lista))).toBe(false)
  })

  it('ao chegar ao mínimo vai sozinho para a lista, uma só vez', () => {
    const r = definirQuantidade(base, 'd', 2, CH, n())
    expect(r.foiParaLista).toBe(true)
    expect(estaNaLista(r.lista, CH, 'Papel')).toBe(true)
    expect(estaAAcabar(item(r.lista))).toBe(true)
    expect(item(r.lista).tem).toBe(true)
    const outra = definirQuantidade(r.lista, 'd', 1, CH, n('m'))
    expect(outra.foiParaLista).toBe(false)
    expect(porComprar(outra.lista, CH)).toBe(1)
  })

  it('sem mínimo vai ao chegar a zero, e zero é não ter', () => {
    const semMinimo = adicionarDespensa(LISTA_VAZIA, 'Sal', 'auto', n('s'), true, { qtd: 1 }).lista
    expect(estaNaLista(semMinimo, CH, 'Sal')).toBe(false)
    const r = definirQuantidade(semMinimo, 's', 0, CH, n())
    expect(r.foiParaLista).toBe(true)
    expect(item(r.lista).tem).toBe(false)
  })

  it('subir a quantidade não dispara nem tira da lista', () => {
    const baixo = definirQuantidade(base, 'd', 1, CH, n()).lista
    const r = definirQuantidade(baixo, 'd', 2, CH, n('m'))
    expect(r.foiParaLista).toBe(false)
    expect(estaNaLista(r.lista, CH, 'Papel')).toBe(true)
  })

  it('definir um mínimo acima do que há põe na lista', () => {
    const r = definirMinimo(base, 'd', 5, CH, n())
    expect(r.foiParaLista).toBe(true)
    expect(definirMinimo(base, 'd', undefined, CH, n()).lista.despensa![0].minimo).toBeUndefined()
  })

  it('comprar soma à quantidade, e desfazer retira', () => {
    const baixo = definirQuantidade(base, 'd', 2, CH, n('i')).lista
    const comQtd = { ...baixo, months: { [CH]: { ...baixo.months[CH], items: baixo.months[CH].items.map((x) => ({ ...x, qty: '6' })) } } }
    const comprado = alternarItem(comQtd, CH, 'i', 9)
    expect(item(comprado).qtd).toBe(8)
    expect(porComprar(comprado, CH)).toBe(0)
    expect(item(alternarItem(comprado, CH, 'i', 10)).qtd).toBe(2)
  })

  it('acabou põe a zero; voltou a haver fica com pelo menos um', () => {
    const acabou = marcarDespensa(base, 'd', false, CH, n())
    expect(item(acabou)).toMatchObject({ qtd: 0, tem: false })
    expect(item(marcarDespensa(acabou, 'd', true, CH, n('m')))).toMatchObject({ qtd: 1, tem: true })
  })

  it('valores inválidos ao ler são ignorados', () => {
    const lido = validarLista({ months: {}, despensa: [{ id: 'a', name: 'A', cat: 'casa', tem: true, at: 1, qtd: 'x', minimo: -1 }, { id: 'b', name: 'B', cat: 'casa', tem: true, at: 1, qtd: 3, minimo: 1 }] })
    expect(lido?.despensa?.[0].qtd).toBeUndefined()
    expect(lido?.despensa?.[0].minimo).toBeUndefined()
    expect(lido?.despensa?.[1]).toMatchObject({ qtd: 3, minimo: 1 })
  })
})

describe('links na despensa', () => {
  it('um produto só da despensa guarda o link e fica entre os conhecidos', () => {
    const base = adicionarDespensa(LISTA_VAZIA, 'Leite', 'auto', { id: 'd', agora: 1 }).lista
    const comLink = definirLink(base, 'leite', 'https://loja.pt/leite')
    expect(produtosConhecidos(comLink).find((p) => p.name === 'Leite')?.link).toBe('https://loja.pt/leite')
    expect(produtosConhecidos(definirLink(comLink, 'Leite', '')).find((p) => p.name === 'Leite')?.link).toBeUndefined()
    expect(produtosConhecidos(definirLink(base, 'Leite', ''))).toEqual([])
  })
})

describe('lojas', () => {
  const n = (id: string) => ({ id, agora: 1 })
  it('começa com as lojas de sempre e não repete nomes', () => {
    expect(lojasAtivas(LISTA_VAZIA).map((l) => l.nome)).toEqual(['Continente', 'Mercadona'])
    expect(adicionarLoja(LISTA_VAZIA, ' continente ', n('x')).repetida).toBe('Continente')
    expect(lojasAtivas(adicionarLoja(LISTA_VAZIA, 'Lidl', n('x')).lista).map((l) => l.nome)).toContain('Lidl')
  })

  it('mudar o nome atualiza produtos e itens; compras mantêm-se pelo id', () => {
    const r = adicionarItem(LISTA_VAZIA, '2026-11', 'Leite', '', 'auto', n('i'), 'Continente')
    const m = renomearLoja(r.lista, 'continente', 'Continente Bom Dia').lista
    expect(m.months['2026-11'].items[0].store).toBe('Continente Bom Dia')
    expect(produtosConhecidos(m)[0].store).toBe('Continente Bom Dia')
    expect(nomeDaLoja(m, 'continente')).toBe('Continente Bom Dia')
    expect(renomearLoja(r.lista, 'continente', 'mercadona').repetida).toBe('Mercadona')
  })

  it('remover tira dos produtos, mas o nome fica para as compras registadas', () => {
    const r = adicionarItem(LISTA_VAZIA, '2026-11', 'Leite', '', 'auto', n('i'), 'Continente')
    const sem = removerLoja(r.lista, 'continente')
    expect(lojasAtivas(sem).map((l) => l.nome)).toEqual(['Mercadona'])
    expect(sem.months['2026-11'].items[0].store).toBe('')
    expect(nomeDaLoja(sem, 'continente')).toBe('Continente')
    expect(lojasAtivas(adicionarLoja(sem, 'Continente', n('y')).lista)).toHaveLength(2)
  })

  it('a loja de um produto só da despensa fica guardada e chega ao que está na lista', () => {
    const base = adicionarDespensa(LISTA_VAZIA, 'Sal', 'auto', n('d')).lista
    const com = definirLojaProduto(base, 'sal', 'Lidl')
    expect(produtosConhecidos(com)[0].store).toBe('Lidl')
    const naLista = adicionarItem(com, '2026-11', 'Sal', '', 'auto', n('i')).lista
    expect(naLista.months['2026-11'].items[0].store).toBe('Lidl')
    expect(definirLojaProduto(naLista, 'Sal', 'Aldi').months['2026-11'].items[0].store).toBe('Aldi')
  })

  it('sobrevivem a guardar e voltar a ler', () => {
    const l = adicionarLoja(LISTA_VAZIA, 'Lidl', n('x')).lista
    expect(validarLista(JSON.parse(JSON.stringify(l)))?.lojas?.map((x) => x.nome)).toContain('Lidl')
  })
})

describe('folha de produtos', () => {
  const xlsx = (linhasXml: string, partilhadas = '') => zipSync({
    'xl/workbook.xml': strToU8('<workbook xmlns:r="r"><sheets><sheet name="Produtos" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/folha.xml"/></Relationships>'),
    'xl/sharedStrings.xml': strToU8(`<sst>${partilhadas}</sst>`),
    'xl/worksheets/folha.xml': strToU8(`<worksheet><sheetData>${linhasXml}</sheetData></worksheet>`),
  })

  it('lê um xlsx com texto partilhado, células em falta e números', () => {
    const b = xlsx(
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Arroz</t></is></c><c r="C2"><v>3</v></c></row>',
      '<si><t>Produto</t></si><si><r><t>Quanti</t></r><r><t>dade</t></r></si>',
    )
    expect(lerFolhaXlsx(b)).toEqual([['Produto', '', 'Quantidade'], ['Arroz', '', '3']])
  })

  it('lê um csv com aspas, os dois separadores e BOM', () => {
    expect(lerFolhaCsv('\uFEFFProduto;Loja\r\n"Arroz; agulha";Lidl\r\n')).toEqual([['Produto', 'Loja'], ['Arroz; agulha', 'Lidl']])
    expect(lerFolhaCsv('Produto,Loja\nSal,Aldi')).toEqual([['Produto', 'Loja'], ['Sal', 'Aldi']])
  })

  it('percebe os títulos, valores estranhos e links maus', () => {
    const r = produtosDaFolha([
      ['Lista da casa'],
      ['PRODUTO', 'Qtd', 'mínimo', 'Categoria', 'Loja', 'Link', 'Preço'],
      ['Arroz', '3.0', '1', 'Mercearia', 'Lidl', 'https://www.lidl.pt/arroz', '1.2000000000000002'],
      ['Sal', 'muito', '', 'Inventada', '', 'javascript:alert(1)', 'caro'],
      ['', '2'],
      ['', '', ''],
    ])
    expect(r.produtos[0]).toEqual({ nome: 'Arroz', qtd: 3, minimo: 1, cat: 'mercearia', loja: 'Lidl', link: 'https://www.lidl.pt/arroz', preco: 120 })
    expect(r.produtos[1]).toEqual({ nome: 'Sal', qtd: undefined, minimo: undefined, cat: '', loja: '', link: '', preco: null })
    expect(r.ignoradas).toBe(1)
    expect(r.linksRecusados).toBe(1)
  })

  it('sem coluna de produto, explica', () => {
    expect(() => produtosDaFolha([['a', 'b']])).toThrow(/Produto/)
  })

  it('carregar duas vezes não duplica, e o vazio não apaga', () => {
    const linha = { nome: 'Arroz', qtd: 3, minimo: 1, cat: 'mercearia', loja: 'Lidl', link: 'https://www.lidl.pt/a', preco: null }
    let i = 0
    const novo = () => ({ id: `n${(i += 1)}`, agora: 1 })
    const um = importarProdutos(LISTA_VAZIA, [linha], '2026-11', novo)
    expect(um).toMatchObject({ novos: 1, atualizados: 0, paraLista: 0 })
    const dois = importarProdutos(um.lista, [{ nome: ' arroz ', cat: '', loja: '', link: '', preco: null }], '2026-11', novo)
    expect(dois).toMatchObject({ novos: 0, atualizados: 1 })
    expect(dois.lista.despensa).toHaveLength(1)
    expect(dois.lista.despensa?.[0]).toMatchObject({ qtd: 3, minimo: 1 })
    const p = produtosConhecidos(dois.lista).find((x) => x.name === 'Arroz')
    expect(p).toMatchObject({ store: 'Lidl', link: 'https://www.lidl.pt/a' })
    expect(lojasAtivas(dois.lista).map((l) => l.nome)).toContain('Lidl')
  })

  it('a folha exportada volta a ler-se igual e protege contra fórmulas', () => {
    const r = importarProdutos(LISTA_VAZIA, [{ nome: 'Arroz; agulha', qtd: 3, minimo: 1, cat: 'mercearia', loja: 'Lidl', link: 'https://www.lidl.pt/a', preco: null }, { nome: '=SOMA(A1)', cat: '', loja: '', link: '', preco: null }], '2026-11', () => ({ id: crypto.randomUUID(), agora: 1 }))
    const texto = folhaDeProdutos(r.lista, (n) => (n.startsWith('Arroz') ? 120 : undefined))
    expect(texto).toContain("'=SOMA(A1)")
    const lida = produtosDaFolha(lerFolhaCsv(texto)).produtos
    expect(lida[0]).toEqual({ nome: 'Arroz; agulha', qtd: 3, minimo: 1, cat: 'mercearia', loja: 'Lidl', link: 'https://www.lidl.pt/a', preco: 120 })
    expect(lida[1].nome).toBe('=SOMA(A1)')
  })
})

describe('juntar dois computadores', () => {
  const CH = '2026-11'
  let i = 0
  const n = () => ({ id: `n${(i += 1)}`, agora: 1 })
  const base = adicionarDespensa(adicionarItem(LISTA_VAZIA, CH, 'Leite', '', 'auto', { id: 'leite', agora: 1 }).lista, 'Papel', 'casa', { id: 'd', agora: 1 }, true, { qtd: 10 }).lista

  it('o que cada um acrescentou fica', () => {
    const a = adicionarItem(base, CH, 'Ovos', '', 'auto', n()).lista
    const b = adicionarItem(base, CH, 'Pão', '', 'auto', n()).lista
    expect(juntarListas(base, a, b).months[CH].items.map((x) => x.name).sort()).toEqual(['Leite', 'Ovos', 'Pão'])
  })

  it('o que um retirou não volta', () => {
    const a = removerItem(base, CH, 'leite')
    expect(juntarListas(base, a, base).months[CH]).toBeUndefined()
    expect(juntarListas(base, base, a).months[CH]).toBeUndefined()
  })

  it('retirar e alterar ao mesmo tempo mantém a alteração', () => {
    const a = removerItem(base, CH, 'leite')
    const b = alternarItem(base, CH, 'leite', 5)
    expect(juntarListas(base, a, b).months[CH].items[0].done).toBe(true)
  })

  it('alterar coisas diferentes do mesmo produto junta as duas', () => {
    const a = { ...base, despensa: base.despensa?.map((x) => ({ ...x, minimo: 2 })) }
    const b = { ...base, despensa: base.despensa?.map((x) => ({ ...x, cat: 'higiene' })) }
    expect(juntarListas(base, a, b).despensa?.[0]).toMatchObject({ minimo: 2, cat: 'higiene', qtd: 10 })
  })

  it('o que os dois gastaram soma-se e não passa de zero', () => {
    const gasta = (q: number) => ({ ...base, despensa: base.despensa?.map((x) => ({ ...x, qtd: q })) })
    expect(juntarListas(base, gasta(8), gasta(7)).despensa?.[0].qtd).toBe(5)
    expect(juntarListas(base, gasta(1), gasta(1)).despensa?.[0]).toMatchObject({ qtd: 0, tem: false })
  })

  it('campos por outra ordem não contam como alteração', () => {
    const lida = validarLista(JSON.parse(JSON.stringify(base)))!
    const local = { ...base, despensa: [] }
    expect(juntarListas(base, local, lida).despensa).toEqual([])
  })

  it('o mesmo produto acrescentado nos dois não fica repetido', () => {
    const a = adicionarItem(base, CH, 'Ovos', '', 'auto', n()).lista
    const b = adicionarItem(base, CH, 'ovos', '', 'auto', n()).lista
    expect(juntarListas(base, a, b).months[CH].items.filter((x) => x.name.toLowerCase() === 'ovos')).toHaveLength(1)
    const da = adicionarDespensa(base, 'Sal', 'auto', n()).lista
    const db = adicionarDespensa(base, 'sal', 'auto', n()).lista
    expect(juntarListas(base, da, db).despensa).toHaveLength(2)
  })

  it('a mesma loja criada nos dois fica uma só, sem perder o nome', () => {
    const a = adicionarLoja(base, 'Lidl', { id: 'a', agora: 1 }).lista
    const b = adicionarLoja(base, 'Lidl', { id: 'b', agora: 1 }).lista
    const j = juntarListas(base, a, b)
    expect(lojasAtivas(j).filter((l) => l.nome === 'Lidl')).toHaveLength(1)
    expect(nomeDaLoja(j, 'a')).toBe('Lidl')
    expect(nomeDaLoja(j, 'b')).toBe('Lidl')
  })

  it('dois computadores a gravar quase ao mesmo tempo não se apagam', async () => {
    const nuvem: { v: unknown } = { v: null }
    const remoto = () => ({ ler: async () => nuvem.v, gravar: async (l: unknown) => { nuvem.v = JSON.parse(JSON.stringify(l)) } })
    const a = criarListaStore(remoto(), memoria(), 'a')
    const b = criarListaStore(remoto(), memoria(), 'b')
    await a.carregar()
    await b.carregar()
    a.alterar((l) => adicionarItem(l, CH, 'Ovos', '', 'auto', n()).lista)
    await waitFor(() => expect(a.estado()).toBe('guardada'))
    b.alterar((l) => adicionarItem(l, CH, 'Pão', '', 'auto', n()).lista)
    await waitFor(() => expect(b.estado()).toBe('guardada'))
    await a.carregar()
    expect(a.obter().months[CH].items.map((x) => x.name).sort()).toEqual(['Ovos', 'Pão'])
    expect(b.obter().months[CH].items.map((x) => x.name).sort()).toEqual(['Ovos', 'Pão'])
  })

  it('num conflito volta a ler, junta e grava', async () => {
    const outro = adicionarItem(LISTA_VAZIA, CH, 'Pão', '', 'auto', { id: 'outro', agora: 1 }).lista
    let nuvem: unknown = null
    let primeira = true
    const r = {
      ler: async () => nuvem,
      gravar: async (l: unknown) => {
        if (primeira) {
          primeira = false
          nuvem = outro
          throw new ConflitoGravacao()
        }
        nuvem = l
      },
    }
    const st = criarListaStore(r, memoria(), 'u')
    st.alterar((l) => adicionarItem(l, CH, 'Ovos', '', 'auto', n()).lista)
    await waitFor(() => expect(st.estado()).toBe('guardada'))
    expect((nuvem as typeof outro).months[CH].items.map((x) => x.name).sort()).toEqual(['Ovos', 'Pão'])
  })

  it('ao entrar numa partilha, a lista própria não se perde', async () => {
    const casa = adicionarItem(LISTA_VAZIA, CH, 'Pão', '', 'auto', { id: 'p', agora: 1 }).lista
    let nuvem: unknown = null
    const st = criarListaStore({ ler: async () => nuvem, gravar: async (l) => { nuvem = l } }, memoria(), 'u')
    st.alterar((l) => adicionarItem(l, CH, 'Ovos', '', 'auto', n()).lista)
    await waitFor(() => expect(st.estado()).toBe('guardada'))
    nuvem = casa
    st.esquecerBase()
    await st.carregar()
    expect(st.obter().months[CH].items.map((x) => x.name).sort()).toEqual(['Ovos', 'Pão'])
  })
})

describe('PartilhaPainel', () => {
  const montar = (inicial: { disponivel: boolean; emCasa: boolean; membros: number }, entrarOk = true) => {
    const est = { ...inicial }
    const api = {
      estado: vi.fn(async () => ({ ...est })),
      criar: vi.fn(async () => { est.emCasa = true; est.membros = 1 }),
      convite: vi.fn(async () => 'ABC234DEF5'),
      entrar: vi.fn(async () => { if (entrarOk) { est.emCasa = true; est.membros = 2 } return entrarOk }),
      sair: vi.fn(async () => { est.emCasa = false; est.membros = 0 }),
    }
    const store = criarListaStore({ ler: async () => null, gravar: async () => {} }, memoria(), 'u')
    const copiar = vi.fn(async () => {})
    render(<PartilhaPainel store={store} api={api} copiar={copiar} />)
    return { api, store, copiar, user: userEvent.setup() }
  }

  it('sem as funções na base de dados, explica e não oferece ações', async () => {
    montar({ disponivel: false, emCasa: false, membros: 0 })
    expect(await screen.findByText(/ainda não está ativa/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Criar código de convite' })).toBeNull()
  })

  it('cria a casa com a lista atual e mostra o código', async () => {
    const { api, user, copiar } = montar({ disponivel: true, emCasa: false, membros: 0 })
    await user.click(await screen.findByRole('button', { name: 'Criar código de convite' }))
    expect(await screen.findByText('ABC234DEF5')).toBeInTheDocument()
    expect(api.criar).toHaveBeenCalledOnce()
    await user.click(screen.getByRole('button', { name: 'Copiar' }))
    expect(copiar).toHaveBeenCalledWith('ABC234DEF5')
  })

  it('um código errado avisa e não muda nada', async () => {
    const { user } = montar({ disponivel: true, emCasa: false, membros: 0 }, false)
    await user.type(await screen.findByRole('textbox', { name: 'Tenho um código' }), 'XXX{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent(/não serve/)
  })

  it('sair pede confirmação', async () => {
    const { api, user } = montar({ disponivel: true, emCasa: true, membros: 2 })
    await user.click(await screen.findByRole('button', { name: 'Deixar de partilhar' }))
    expect(api.sair).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Sim, deixar' }))
    await waitFor(() => expect(api.sair).toHaveBeenCalledOnce())
    expect(await screen.findByText(/Deixaste de partilhar/)).toBeInTheDocument()
  })
})

describe('histórico de preços', () => {
  const lido = (centimos: number | null, loja = 'Lidl', data = '2026-11-06') => ({ centimos, loja, data, mes: data.slice(0, 7), origem: 'loja' as const })
  const euros = (c: number) => `${(c / 100).toFixed(2)}€`
  it('guarda o preço anterior e diz se subiu ou desceu', () => {
    const a = comHistorico(undefined, lido(100, 'Lidl', '2026-10-01'))
    expect(notaDoPreco(a, euros)).toBe('')
    const b = comHistorico(a, lido(120))
    expect(b.anterior).toEqual({ centimos: 100, data: '2026-10-01' })
    expect(notaDoPreco(b, euros)).toBe('subiu 0.20€')
    expect(notaDoPreco(comHistorico(b, lido(90)), euros)).toBe('desceu 0.30€')
  })
  it('compara lojas e usa a loja do produto nos preços escritos', () => {
    const a = comHistorico(undefined, lido(120, 'Lidl'))
    const b = comHistorico(a, { ...lido(100, ''), origem: 'manual' }, 'Aldi')
    expect(notaDoPreco(b, euros)).toContain('mais barato: Aldi 1.00€')
    expect(Object.keys(b.porLoja ?? {})).toEqual(['Lidl', 'Aldi'])
  })
  it('uma leitura falhada não apaga o histórico', () => {
    const a = comHistorico(comHistorico(undefined, lido(100)), lido(120))
    const f = comHistorico(a, lido(null))
    expect(f.centimos).toBeNull()
    expect(f.anterior?.centimos).toBe(100)
    expect(f.porLoja?.Lidl.centimos).toBe(120)
    expect(notaDoPreco(f, euros)).toBe('')
  })
})

describe('registar gastos pelo chat', () => {
  const CH = '2026-11'
  const n = () => ({ id: crypto.randomUUID(), agora: new Date(2026, 10, 6).getTime() })
  let l = adicionarDespensa(LISTA_VAZIA, 'Papel higiénico', 'casa', n(), true, { qtd: 5, minimo: 2 }).lista
  l = adicionarDespensa(l, 'Leite', 'frescos', n()).lista
  l = adicionarDespensa(l, 'Massa fusilli', 'mercearia', n(), true, { qtd: 3 }).lista
  l = adicionarDespensa(l, 'Massa esparguete', 'mercearia', n(), true, { qtd: 3 }).lista
  const q = (lista: Lista, nome: string) => lista.despensa?.find((x) => x.name === nome)?.qtd

  it('gasta a quantidade pedida, em número ou por extenso', () => {
    expect(q(registarGasto(l, 'gastei 2 rolos de papel', CH, n)!.lista, 'Papel higiénico')).toBe(3)
    expect(q(registarGasto(l, 'Usei dois rolos de Papel higiénico', CH, n)!.lista, 'Papel higiénico')).toBe(3)
    expect(q(registarGasto(l, 'gastei papel', CH, n)!.lista, 'Papel higiénico')).toBe(4)
  })
  it('ao chegar ao mínimo, diz que foi para a lista', () => {
    const r = registarGasto(l, 'gastei 3 de papel', CH, n)!
    expect(r.resposta).toMatch(/foi para a lista/)
    expect(estaNaLista(r.lista, CH, 'Papel higiénico')).toBe(true)
  })
  it('acabou funciona também sem quantidade', () => {
    const r = registarGasto(l, 'acabou o leite', CH, n)!
    expect(r.lista.despensa?.find((x) => x.name === 'Leite')?.tem).toBe(false)
    expect(estaNaLista(r.lista, CH, 'Leite')).toBe(true)
  })
  it('sem quantidade, explica e não altera', () => {
    const r = registarGasto(l, 'gastei leite', CH, n)!
    expect(r.alterou).toBe(false)
    expect(r.lista).toBe(l)
  })
  it('se houver dúvida, pergunta e não altera', () => {
    const r = registarGasto(l, 'gastei massa', CH, n)!
    expect(r.alterou).toBe(false)
    expect(r.resposta).toMatch(/Massa fusilli.*Massa esparguete/)
  })
  it('o resto segue para a conversa normal', () => {
    expect(registarGasto(l, 'gastei 20 euros no jantar', CH, n)).toBeNull()
    expect(registarGasto(l, 'gastei 5 minutos a correr', CH, n)).toBeNull()
    expect(registarGasto(l, 'quanto papel tenho?', CH, n)).toBeNull()
    expect(registarGasto(l, 'o papel acabou?', CH, n)).toBeNull()
  })
})

describe('passaFiltro', () => {
  it('o texto procura no nome, na loja e no tipo, sem acentos', () => {
    const f = { ...FILTRO_VAZIO, texto: 'champo' }
    expect(passaFiltro(f, 'Champô', 'higiene', '')).toBe(true)
    expect(passaFiltro({ ...FILTRO_VAZIO, texto: 'lidl' }, 'Arroz', 'mercearia', 'Lidl')).toBe(true)
    expect(passaFiltro({ ...FILTRO_VAZIO, texto: 'merce' }, 'Arroz', 'mercearia', '')).toBe(true)
    expect(passaFiltro({ ...FILTRO_VAZIO, texto: 'leite' }, 'Arroz', 'mercearia', '')).toBe(false)
  })
  it('sem loja só mostra os produtos sem loja', () => {
    expect(passaFiltro({ ...FILTRO_VAZIO, loja: SEM_LOJA }, 'Arroz', 'mercearia', '')).toBe(true)
    expect(passaFiltro({ ...FILTRO_VAZIO, loja: SEM_LOJA }, 'Arroz', 'mercearia', 'Lidl')).toBe(false)
    expect(passaFiltro({ ...FILTRO_VAZIO, loja: 'lidl' }, 'Arroz', 'mercearia', 'Lidl')).toBe(true)
  })
})
