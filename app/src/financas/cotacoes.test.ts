import { describe, expect, it, vi } from 'vitest'
import { buscarCotacoes, lerCambioDoBce, lerCotacaoDaPagina, precisamCotacao, simbolosAPesquisar } from './cotacoes'
import type { Investimento } from './orcamento'

const pagina = (ticker: string, preco: string) => `<title>Empresa (${ticker}) Price &amp; News - Google Finance</title><div class="N6SYTe"><span jsname="x" class=""><span>${preco}</span></span></div>`
const GENERICA = '<title>Google Finance</title>'
const BCE = "<Cube time='2026-11-06'><Cube currency='USD' rate='1.25'/></Cube>"
const inv = (p: Partial<Investimento>): Investimento => ({ id: 'a', nome: 'A', ticker: 'AAA', pctObjetivo: 0, qtd: 1, preco: 100, precoData: '2026-01-01', ...p })

describe('leitura da página', () => {
  it('lê euros e dólares, com separador de milhares', () => {
    expect(lerCotacaoDaPagina(pagina('AAA', '€165.50'), 'AAA')).toEqual({ valor: 165.5, moeda: 'EUR' })
    expect(lerCotacaoDaPagina(pagina('AAA', '$1,262.63'), 'AAA')).toEqual({ valor: 1262.63, moeda: 'USD' })
  })

  it('recusa outra empresa, página genérica e moeda desconhecida', () => {
    expect(lerCotacaoDaPagina(pagina('BBB', '$10.00'), 'AAA')).toBeNull()
    expect(lerCotacaoDaPagina(GENERICA, 'AAA')).toBeNull()
    expect(lerCotacaoDaPagina(pagina('AAA', '£10.00'), 'AAA')).toBeNull()
  })

  it('lê o câmbio do BCE', () => {
    expect(lerCambioDoBce(BCE)).toEqual({ usd: 1.25, data: '2026-11-06' })
    expect(lerCambioDoBce('<erro/>')).toBeNull()
  })
})

describe('símbolos', () => {
  it('usa o símbolo já encontrado, o que foi escrito, ou experimenta as bolsas', () => {
    expect(simbolosAPesquisar({ ticker: 'AAA', simbolo: 'AAA:NYSE' })).toEqual(['AAA:NYSE'])
    expect(simbolosAPesquisar({ ticker: 'aaa:ams' })).toEqual(['AAA:AMS'])
    expect(simbolosAPesquisar({ ticker: 'AAA' })).toContain('AAA:NASDAQ')
    expect(simbolosAPesquisar({ ticker: '' })).toEqual([])
  })

  it('ignora o que não tem ticker e o que já foi lido hoje', () => {
    const lista = [inv({ id: '1', ticker: '' }), inv({ id: '2', cotacaoEm: '2026-11-06' }), inv({ id: '3', cotacaoEm: '2026-11-05' })]
    expect(precisamCotacao(lista, '2026-11-06').map((i) => i.id)).toEqual(['3'])
  })
})

describe('buscarCotacoes', () => {
  it('converte dólares ao câmbio e guarda a origem', async () => {
    const ler = { cotacao: vi.fn(async (s: string) => (s === 'AAA:NYSE' ? pagina('AAA', '$100.00') : GENERICA)), cambio: vi.fn(async () => BCE) }
    const { novos, falhas } = await buscarCotacoes([inv({})], '2026-11-06', ler)
    expect(falhas).toEqual([])
    expect(novos.a).toEqual({ preco: 8000, precoData: '2026-11-06', cotacaoEm: '2026-11-06', simbolo: 'AAA:NYSE', precoOrigem: { valor: 100, moeda: 'USD', cambio: 1.25 } })
  })

  it('euros não precisam de câmbio', async () => {
    const ler = { cotacao: async () => pagina('AAA', '€50.00'), cambio: vi.fn(async () => BCE) }
    const { novos } = await buscarCotacoes([inv({})], '2026-11-06', ler)
    expect(novos.a.preco).toBe(5000)
    expect(ler.cambio).not.toHaveBeenCalled()
  })

  it('sem câmbio não grava dólares como euros', async () => {
    const ler = { cotacao: async () => pagina('AAA', '$100.00'), cambio: async () => { throw new Error('sem rede') } }
    const { novos, falhas } = await buscarCotacoes([inv({})], '2026-11-06', ler)
    expect(novos).toEqual({})
    expect(falhas).toEqual(['AAA'])
  })

  it('uma falha não impede as outras', async () => {
    const ler = { cotacao: async (s: string) => { if (s.startsWith('MAU')) throw new Error('falhou'); return pagina('AAA', '€50.00') }, cambio: async () => BCE }
    const { novos, falhas } = await buscarCotacoes([inv({ id: 'm', ticker: 'MAU' }), inv({})], '2026-11-06', ler)
    expect(falhas).toEqual(['MAU'])
    expect(Object.keys(novos)).toEqual(['a'])
  })
})
