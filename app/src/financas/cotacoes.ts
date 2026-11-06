import type { Investimento } from './orcamento'

// Cotações do Google Finance e câmbio do Banco Central Europeu. A app só pede o
// símbolo: nunca envia quantidades nem valores. Se algo falhar, o preço antigo fica.

export type Cotacao = { valor: number; moeda: 'EUR' | 'USD' }
export type Cambio = { usd: number; data: string }
export type Leitor = { cotacao: (simbolo: string) => Promise<string>; cambio: () => Promise<string> }

const BOLSAS = ['NASDAQ', 'NYSE', 'NYSEARCA', 'AMS']

const simboloBase = (ticker: string) => ticker.trim().toUpperCase().split(':')[0]

export function simbolosAPesquisar(i: Pick<Investimento, 'ticker' | 'simbolo'>): string[] {
  if (i.simbolo) return [i.simbolo]
  const ticker = i.ticker.trim().toUpperCase()
  if (!ticker) return []
  return ticker.includes(':') ? [ticker] : BOLSAS.map((b) => `${ticker}:${b}`)
}

// O título tem de nomear o ticker: uma bolsa errada devolve uma página genérica
export function lerCotacaoDaPagina(html: string, ticker: string): Cotacao | null {
  const titulo = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? ''
  if (!titulo.includes(`(${simboloBase(ticker)})`)) return null
  const preco = /class="N6SYTe"><span[^>]*><span>([^<\d]*)([\d,]+(?:\.\d+)?)</.exec(html)
  if (!preco) return null
  const valor = Number(preco[2].replace(/,/g, ''))
  if (!Number.isFinite(valor) || valor <= 0) return null
  const sinal = preco[1].trim()
  if (sinal === '€') return { valor, moeda: 'EUR' }
  if (sinal === '$') return { valor, moeda: 'USD' }
  return null
}

export function lerCambioDoBce(xml: string): Cambio | null {
  const usd = Number(/currency=['"]USD['"]\s+rate=['"]([\d.]+)['"]/.exec(xml)?.[1])
  const data = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1]
  return usd > 0 && data ? { usd, data } : null
}

export const precisamCotacao = (lista: Investimento[], hoje: string) => lista.filter((i) => i.ticker.trim() && i.cotacaoEm !== hoje)

export async function buscarCotacoes(lista: Investimento[], hoje: string, ler: Leitor): Promise<{ novos: Record<string, Partial<Investimento>>; falhas: string[] }> {
  const novos: Record<string, Partial<Investimento>> = {}
  const falhas: string[] = []
  let cambio: Cambio | null | undefined

  for (const i of lista) {
    let achado: { simbolo: string; cotacao: Cotacao } | null = null
    for (const simbolo of simbolosAPesquisar(i)) {
      try {
        const cotacao = lerCotacaoDaPagina(await ler.cotacao(simbolo), i.ticker)
        if (cotacao) { achado = { simbolo, cotacao }; break }
      } catch { /* tenta a bolsa seguinte */ }
    }
    if (!achado) { falhas.push(i.ticker || i.nome); continue }

    const { simbolo, cotacao } = achado
    let preco = Math.round(cotacao.valor * 100)
    if (cotacao.moeda === 'USD') {
      if (cambio === undefined) cambio = await ler.cambio().then(lerCambioDoBce).catch(() => null)
      // sem câmbio não se grava: dólares nunca passam por euros
      if (!cambio) { falhas.push(i.ticker || i.nome); continue }
      preco = Math.round((cotacao.valor / cambio.usd) * 100)
    }
    novos[i.id] = {
      preco,
      precoData: hoje,
      cotacaoEm: hoje,
      simbolo,
      precoOrigem: cotacao.moeda === 'USD' && cambio ? { valor: cotacao.valor, moeda: 'USD', cambio: cambio.usd } : { valor: cotacao.valor, moeda: 'EUR' },
    }
  }
  return { novos, falhas }
}
