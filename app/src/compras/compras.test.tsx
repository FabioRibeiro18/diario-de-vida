import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ComprasPage } from './ComprasPage'
import {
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

describe('ComprasPage', () => {
  function montar() {
    const dados: { v: Lista | null } = { v: null }
    const store = criarListaStore({ ler: async () => dados.v, gravar: async (l) => { dados.v = l } }, memoria(), 'u')
    const copiar = vi.fn(async () => {})
    render(<ComprasPage store={store} hoje="2026-11-05" copiar={copiar} />)
    return { user: userEvent.setup(), copiar, store }
  }

  it('adiciona, marca, remove e anula', async () => {
    const { user } = montar()
    await user.type(screen.getByRole('textbox', { name: 'Item' }), 'Leite{Enter}')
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
    await user.type(screen.getByRole('textbox', { name: 'Item' }), 'Pão{Enter}')
    await user.click(screen.getByRole('button', { name: 'Copiar lista' }))
    await waitFor(() => expect(copiar).toHaveBeenCalled())
  })
})
