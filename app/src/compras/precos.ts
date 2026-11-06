import { extrairJson, type PedirIa } from '../ia/ia'
import { normalizar, type Produto } from './lista'

// O modelo local não tem internet: isto é uma estimativa de ordem de grandeza, não o preço da loja.
export type Precos = { mes: string; porProduto: Record<string, number> }

type Armazem = { getItem(k: string): string | null; setItem(k: string, v: string): void }

const MAX_PRODUTOS = 40
const MAX_EUROS = 500

const PROMPT =
  'Estimas preços de supermercado em Portugal, em euros, por unidade ou embalagem habitual. Responde APENAS em JSON sem markdown: {"precos":[{"i":0,"euros":1.25}]}. "i" é o número do produto. Se não fizeres ideia, omite esse produto.'

function chave(uid: string) {
  return `dv2:${uid}:precos`
}

export function lerPrecos(storage: Armazem, uid: string): Precos {
  try {
    const v = JSON.parse(storage.getItem(chave(uid)) ?? 'null') as Partial<Precos> | null
    if (v && typeof v.mes === 'string' && v.porProduto && typeof v.porProduto === 'object') return { mes: v.mes, porProduto: v.porProduto }
  } catch {
    // sem cópia válida, volta a estimar
  }
  return { mes: '', porProduto: {} }
}

export function guardarPrecos(storage: Armazem, uid: string, precos: Precos): void {
  try {
    storage.setItem(chave(uid), JSON.stringify(precos))
  } catch {
    // tenta de novo na próxima vez que a página abrir
  }
}

export async function estimarPrecos(produtos: Produto[], mes: string, pedir: PedirIa): Promise<Precos> {
  const lote = produtos.slice(0, MAX_PRODUTOS)
  const linhas = lote.map((p, i) => `${i}: ${p.name}${p.store ? ` (${p.store})` : ''}`).join('\n')
  const texto = await pedir({ systemPrompt: PROMPT, userPrompt: linhas, maxTokens: 900, purpose: 'precos' })
  const r = extrairJson(texto) as { precos?: { i?: unknown; euros?: unknown }[] }
  const porProduto: Record<string, number> = {}
  for (const s of Array.isArray(r?.precos) ? r.precos : []) {
    const p = lote[Number(s?.i)]
    const euros = Number(s?.euros)
    if (p && Number.isFinite(euros) && euros > 0 && euros <= MAX_EUROS) porProduto[normalizar(p.name)] = Math.round(euros * 100)
  }
  return { mes, porProduto }
}

// ── Preços lidos da página do produto ──

export type PrecoLoja = { centimos: number; data: string }
// `anterior` e `porLoja` guardam a evolução e a comparação entre lojas
export type PrecoLido = { centimos: number | null; loja: string; data: string; mes: string; origem: 'loja' | 'modelo' | 'manual'; anterior?: PrecoLoja; porLoja?: Record<string, PrecoLoja> }

export function comHistorico(antigo: PrecoLido | undefined, novo: PrecoLido, lojaDoProduto = ''): PrecoLido {
  if (novo.centimos === null) {
    // uma leitura falhada não apaga o que se sabia
    return { ...novo, ...(antigo?.anterior ? { anterior: antigo.anterior } : {}), ...(antigo?.porLoja ? { porLoja: antigo.porLoja } : {}) }
  }
  const nomeLoja = novo.loja || lojaDoProduto
  const anterior = antigo?.centimos !== null && antigo?.centimos !== undefined && antigo.centimos !== novo.centimos ? { centimos: antigo.centimos, data: antigo.data } : antigo?.anterior
  const porLoja = { ...antigo?.porLoja, ...(nomeLoja ? { [nomeLoja]: { centimos: novo.centimos, data: novo.data } } : {}) }
  return { ...novo, ...(anterior ? { anterior } : {}), ...(Object.keys(porLoja).length ? { porLoja } : {}) }
}

// "subiu 0,20 €" e, havendo preços de mais de uma loja, qual é a mais barata
export function notaDoPreco(l: PrecoLido, euros: (c: number) => string): string {
  if (l.centimos === null) return ''
  const partes: string[] = []
  if (l.anterior && l.anterior.centimos !== l.centimos) {
    const d = l.centimos - l.anterior.centimos
    partes.push(`${d > 0 ? 'subiu' : 'desceu'} ${euros(Math.abs(d))}`)
  }
  const lojas = Object.entries(l.porLoja ?? {}).sort(([, a], [, b]) => a.centimos - b.centimos)
  if (lojas.length > 1 && lojas[0][1].centimos < lojas[lojas.length - 1][1].centimos) {
    partes.push(`mais barato: ${lojas[0][0]} ${euros(lojas[0][1].centimos)}`)
  }
  return partes.join(' · ')
}
export type PrecosLidos = Record<string, PrecoLido>

function chaveLidos(uid: string) {
  return `dv2:${uid}:precos-lidos`
}

export function lerLidos(storage: Armazem, uid: string): PrecosLidos {
  try {
    const v = JSON.parse(storage.getItem(chaveLidos(uid)) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export function guardarLidos(storage: Armazem, uid: string, lidos: PrecosLidos): void {
  try {
    storage.setItem(chaveLidos(uid), JSON.stringify(lidos))
  } catch {
    // volta a ler na próxima vez que a página abrir
  }
}

export function validarLink(texto: string): { link: string } | { erro: string } {
  let url: URL
  try {
    url = new URL(texto.trim())
  } catch {
    return { erro: 'Cola o endereço completo da página do produto.' }
  }
  if (url.protocol !== 'https:') return { erro: 'O endereço tem de começar por https://.' }
  if (url.hostname.split('.').includes('amazon')) return { erro: 'A Amazon não é lida automaticamente. Escreve o preço à mão.' }
  return { link: url.href }
}

export function lojaDoLink(link: string): string {
  const host = new URL(link).hostname.replace(/^www\./, '')
  if (host.includes('continente')) return 'Continente'
  if (host.includes('primor')) return 'Primor'
  if (host.includes('mercadona')) return 'Mercadona'
  return host
}

function paraCentimos(v: unknown): number | null {
  const n = Number(String(v ?? '').trim().replace(',', '.'))
  return Number.isFinite(n) && n > 0 && n <= MAX_EUROS ? Math.round(n * 100) : null
}

function precoDoProduto(v: unknown): number | null {
  if (Array.isArray(v)) {
    for (const x of v) {
      const r = precoDoProduto(x)
      if (r !== null) return r
    }
    return null
  }
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (o['@graph']) return precoDoProduto(o['@graph'])
  if (o['@type'] !== 'Product') return null
  const oferta = (Array.isArray(o.offers) ? o.offers[0] : o.offers) as Record<string, unknown> | undefined
  return paraCentimos(oferta?.price ?? oferta?.lowPrice)
}

// O preço que a própria loja declara para o produto da página: não há nada para adivinhar.
export function precoDeclarado(html: string): number | null {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const r = precoDoProduto(JSON.parse(m[1].trim()))
      if (r !== null) return r
    } catch {
      // bloco inválido: tenta o seguinte
    }
  }
  const meta = html.match(/(?:product:price:amount|itemprop="price")"?[^>]*?content="([\d.,]+)"/i)
  return meta ? paraCentimos(meta[1]) : null
}

const PROMPT_ESCOLHA =
  'Recebes valores em euros de uma pagina de produto, pela ordem em que aparecem. Num desconto, o preco antigo vem primeiro e o preco atual vem depois. Responde APENAS em JSON: {"i":0}, com o numero do preco atual do produto indicado, ou {"i":null} se nao for claro.'

export function valoresEmEuros(html: string): number[] {
  const texto = html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&euro;/g, '€').replace(/&nbsp;|\s+/g, ' ')
  const valores: number[] = []
  // os valores por medida (3,00 € / 100 ml) nunca são o preço do produto
  for (const m of texto.matchAll(/(\d+[.,]\d{2})\s*€(?!\s*\/)/g)) {
    const c = paraCentimos(m[1])
    if (c !== null) valores.push(c)
  }
  return valores.slice(0, 8)
}

// O modelo só pode escolher entre valores que estão na página, nunca escrever um.
export async function lerPrecoDaPagina(html: string, nome: string, pedir: PedirIa): Promise<{ centimos: number; origem: 'loja' | 'modelo' } | null> {
  const declarado = precoDeclarado(html)
  if (declarado !== null) return { centimos: declarado, origem: 'loja' }
  const valores = valoresEmEuros(html)
  if (!valores.length) return null
  try {
    const lista = valores.map((c, i) => `${i}: ${(c / 100).toFixed(2)} €`).join('\n')
    const r = extrairJson(await pedir({ systemPrompt: PROMPT_ESCOLHA, userPrompt: `Produto: ${nome}\nValores:\n${lista}`, maxTokens: 40, purpose: 'precos' })) as { i?: unknown }
    const c = r?.i === null ? undefined : valores[Number(r?.i)]
    return c === undefined ? null : { centimos: c, origem: 'modelo' }
  } catch {
    return null
  }
}

export type LeituraProduto = { nome: string; link: string }

export async function lerProduto(p: LeituraProduto, mes: string, hoje: string, lerPagina: (url: string) => Promise<string>, pedir: PedirIa): Promise<PrecoLido | null> {
  const loja = lojaDoLink(p.link)
  try {
    const r = await lerPrecoDaPagina(await lerPagina(p.link), p.nome, pedir)
    return { centimos: r?.centimos ?? null, origem: r?.origem ?? 'loja', loja, data: hoje, mes }
  } catch {
    // sem internet tenta quando a página voltar a abrir; com a loja a recusar, só no mês seguinte
    return navigator.onLine ? { centimos: null, origem: 'loja', loja, data: hoje, mes } : null
  }
}

// Uma página de cada vez, com uma pausa: é uma leitura pessoal, não uma recolha.
export async function lerEmFalta(produtos: LeituraProduto[], lidos: PrecosLidos, mes: string, hoje: string, lerPagina: (url: string) => Promise<string>, pedir: PedirIa, aoLer: (nome: string, preco: PrecoLido) => void, pausaMs = 2000): Promise<void> {
  const porLer = produtos.filter((p) => lidos[normalizar(p.nome)]?.mes !== mes)
  for (const [i, p] of porLer.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, pausaMs))
    const preco = await lerProduto(p, mes, hoje, lerPagina, pedir)
    if (preco) aoLer(p.nome, preco)
  }
}
