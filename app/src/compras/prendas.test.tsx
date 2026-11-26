import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ComprasPage } from './ComprasPage'
import { juntarListas } from './juntar'
import { LISTA_VAZIA, criarListaStore, validarLista, type Lista } from './lista'
import { partesCasa } from './partesCasa'
import {
  adicionarPrenda,
  alterarPrenda,
  anoDasPrendas,
  definirOrcamento,
  definirOrcamentoPessoa,
  epocaDeNatal,
  guardarPrendasAtivo,
  finalizarPessoa,
  lerPrendasAtivo,
  orcamentoDaPessoa,
  porPessoa,
  prendasDoAno,
  resumoPrendas,
} from './prendas'

function memoria() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

const com = (l: Lista, id: string, para: string, preco?: number, ano = 2026) => adicionarPrenda(l, { id, ano, para, ideia: `ideia ${id}`, preco })

describe('Prendas de Natal: dados', () => {
  it('em janeiro ainda conta o Natal anterior; a época é novembro e dezembro', () => {
    expect(anoDasPrendas('2027-01-05')).toBe(2026)
    expect(anoDasPrendas('2026-11-12')).toBe(2026)
    expect(epocaDeNatal('2026-11-12')).toBe(true)
    expect(epocaDeNatal('2026-03-01')).toBe(false)
  })

  it('não aceita prenda sem pessoa', () => {
    expect(adicionarPrenda(LISTA_VAZIA, { id: 'a', ano: 2026, para: '  ', ideia: 'x' })).toBe(LISTA_VAZIA)
  })

  it('soma o gasto só das que já foram compradas e compara com o orçamento', () => {
    let l = com(LISTA_VAZIA, 'a', 'Mãe', 3000)
    l = com(l, 'b', 'Pai', 2000)
    l = com(l, 'c', 'Mãe', 1000)
    l = com(l, 'd', 'Avó', 5000, 2025)
    l = alterarPrenda(l, 'a', { estado: 'comprada' })
    l = definirOrcamento(l, 2026, 5000)
    expect(resumoPrendas(l, 2026)).toEqual({ total: 3, porComprar: 2, gasto: 3000, previsto: 6000, semValor: 0, orcamento: 5000 })
    expect(porPessoa(prendasDoAno(l, 2026)).map((g) => [g.para, g.prendas.length])).toEqual([['Mãe', 2], ['Pai', 1]])
  })

  it('sobrevive à validação e junta o que cada computador acrescentou', () => {
    const base = com(LISTA_VAZIA, 'a', 'Mãe')
    const local = alterarPrenda(com(base, 'b', 'Pai'), 'a', { estado: 'embrulhada' })
    const remota = definirOrcamento(com(base, 'c', 'Irmã'), 2026, 20000)
    const junta = validarLista(JSON.parse(JSON.stringify(juntarListas(base, local, remota))))
    expect(junta?.prendas?.map((p) => [p.id, p.estado]).sort()).toEqual([['a', 'embrulhada'], ['b', 'ideia'], ['c', 'ideia']])
    expect(junta?.prendasOrcamento).toEqual({ 2026: 20000 })
  })

  it('a opção é de cada conta e a área só existe depois de ligada', () => {
    const s = memoria()
    guardarPrendasAtivo(s, 'fabio', true)
    expect(lerPrendasAtivo(s, 'fabio')).toBe(true)
    expect(lerPrendasAtivo(s, 'marta')).toBe(false)
    expect(partesCasa({ receitas: true, partilha: true }).some((p) => p.id === 'prendas')).toBe(false)
    expect(partesCasa({ receitas: true, partilha: true, prendas: true }).some((p) => p.id === 'prendas')).toBe(true)
  })
})

describe('Prendas de Natal: previsto pelos orçamentos', () => {
  it('conta o maior entre orçamento e prendas; finalizada conta só o gasto', () => {
    let l = com(LISTA_VAZIA, 'a', 'Mãe', 1000)
    l = definirOrcamentoPessoa(l, 2026, 'Mãe', 3000) // orçamento acima das prendas: 30
    l = com(l, 'b', 'Pai', 4000)
    l = definirOrcamentoPessoa(l, 2026, 'Pai', 2500) // prendas acima do orçamento: 40
    l = com(l, 'c', 'Avó', 500)
    l = definirOrcamentoPessoa(l, 2026, 'Avó', 2000)
    l = finalizarPessoa(l, 2026, 'Avó', true) // finalizada: 5
    l = com(l, 'd', 'Tio') // sem nada
    expect(resumoPrendas(l, 2026)).toMatchObject({ previsto: 7500, semValor: 1 })
  })
})

describe('Prendas de Natal: finalizar', () => {
  it('finaliza só aquela pessoa nesse ano, sobrevive à validação e reabre', () => {
    let l = com(LISTA_VAZIA, 'a', 'Mãe')
    l = com(l, 'b', 'mãe ')
    l = com(l, 'c', 'Pai')
    l = com(l, 'd', 'Mãe', undefined, 2025)
    l = finalizarPessoa(l, 2026, 'Mãe', true)
    expect(l.prendas?.filter((p) => p.fechada).map((p) => p.id)).toEqual(['a', 'b'])
    const v = validarLista(JSON.parse(JSON.stringify(l)))!
    expect(v.prendas?.filter((p) => p.fechada).map((p) => p.id)).toEqual(['a', 'b'])
    expect(finalizarPessoa(v, 2026, 'Mãe', false).prendas?.some((p) => 'fechada' in p)).toBe(false)
  })
})

describe('Prendas de Natal: ecrã', () => {
  function pagina(prendas: boolean) {
    let guardada: Lista = LISTA_VAZIA
    const remoto = { ler: async () => guardada, gravar: async (l: Lista) => { guardada = l } }
    const store = criarListaStore(remoto, memoria(), 'u1')
    render(<ComprasPage store={store} hoje="2026-11-12" copiar={async () => {}} guardarFicheiro={() => {}} uid="u1" armazem={memoria()} pedirLocal={async () => ''} lerPagina={async () => ''} prendas={prendas} />)
    return store
  }

  it('não aparece em Casa sem estar ligada', () => {
    pagina(false)
    expect(screen.queryByRole('button', { name: 'Prendas de Natal' })).toBeNull()
  })

  it('adiciona uma prenda, marca-a como comprada e mostra o gasto', async () => {
    const store = pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Prendas de Natal' }))
    await userEvent.type(screen.getByLabelText('Para quem'), 'Mãe')
    await userEvent.type(screen.getByLabelText('Prenda'), 'Livro')
    await userEvent.type(screen.getByLabelText('Preço'), '19,90')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(store.obter().prendas).toMatchObject([{ ano: 2026, para: 'Mãe', ideia: 'Livro', preco: 1990, estado: 'ideia' }])
    await userEvent.selectOptions(screen.getByLabelText('Estado da prenda para Mãe'), 'comprada')
    expect(resumoPrendas(store.obter(), 2026).gasto).toBe(1990)
  })

  it('junta mais prendas à mesma pessoa, cada uma com o seu valor', async () => {
    const store = pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Prendas de Natal' }))
    await userEvent.type(screen.getByLabelText('Para quem'), 'Mãe')
    await userEvent.type(screen.getByLabelText('Prenda'), 'Livro')
    await userEvent.type(screen.getByLabelText('Preço'), '20')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    await userEvent.type(screen.getByLabelText('Outra prenda para Mãe'), 'Cachecol')
    await userEvent.type(screen.getByLabelText('Preço da outra prenda para Mãe'), '12,50')
    await userEvent.selectOptions(screen.getByLabelText('Estado da outra prenda para Mãe'), 'comprada')
    await userEvent.click(screen.getByRole('button', { name: 'Juntar' }))
    expect(store.obter().prendas?.map((p) => [p.para, p.ideia, p.preco, p.estado])).toEqual([['Mãe', 'Livro', 2000, 'ideia'], ['Mãe', 'Cachecol', 1250, 'comprada']])
    expect((screen.getByLabelText('Estado da outra prenda para Mãe') as HTMLSelectElement).value).toBe('ideia')
    expect(screen.getByRole('heading', { name: /Mãe/ }).textContent).toContain('32,50')
    expect(screen.queryByLabelText('Quem trata')).toBeNull()
  })

  it('finalizar encolhe a pessoa numa linha e reabrir volta a mostrar tudo', async () => {
    const store = pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Prendas de Natal' }))
    await userEvent.type(screen.getByLabelText('Para quem'), 'Avó')
    await userEvent.type(screen.getByLabelText('Prenda'), 'Manta')
    await userEvent.type(screen.getByLabelText('Preço'), '25')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Finalizar prendas de Avó' }))
    expect(store.obter().prendas?.[0].fechada).toBe(true)
    expect(screen.getByRole('heading', { name: /Avó/ }).textContent).toMatch(/Finalizado.*1 prenda.*25,00/)
    expect(screen.queryByLabelText('Outra prenda para Avó')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Reabrir prendas de Avó' }))
    expect(store.obter().prendas?.[0].fechada).toBeUndefined()
    expect(screen.getByLabelText('Outra prenda para Avó')).toBeTruthy()
  })

  it('cada pessoa tem o seu orçamento e avisa quando passa', async () => {
    const store = pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Prendas de Natal' }))
    await userEvent.type(screen.getByLabelText('Para quem'), 'Pai')
    await userEvent.type(screen.getByLabelText('Preço'), '40')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    await userEvent.type(screen.getByLabelText('Orçamento para Pai'), '30{Enter}')
    expect(orcamentoDaPessoa(store.obter(), 2026, 'pai')).toBe(3000)
    expect(resumoPrendas(store.obter(), 2026).orcamento).toBeNull()
    const h = screen.getByRole('heading', { name: /Pai/ })
    expect(h.textContent).toMatch(/40,00.*de.*30,00/)
    expect(h.querySelector('.prendas-passou')).not.toBeNull()
    const volta = validarLista(JSON.parse(JSON.stringify(store.obter())))
    expect(orcamentoDaPessoa(volta!, 2026, 'Pai')).toBe(3000)
  })

  it('recusa um preço impossível', async () => {
    const store = pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Prendas de Natal' }))
    await userEvent.type(screen.getByLabelText('Para quem'), 'Pai')
    await userEvent.type(screen.getByLabelText('Preço'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(screen.getByRole('alert').textContent).toContain('preço')
    expect(store.obter().prendas).toBeUndefined()
  })
})
