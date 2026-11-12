import { unzipSync } from 'fflate'
import { CATEGORIAS, lerValor, normalizar, produtosConhecidos, type Lista, type ProdutoImportado } from './lista'
import { validarLink } from './precos'

// Carregar produtos de uma folha: .xlsx ou .csv, com os títulos na primeira linha que os tiver.

const MAX_FICHEIRO = 10 * 1024 * 1024
const MAX_DESCOMPRIMIDO = 60 * 1024 * 1024
const MAX_LINHAS = 2000

const TITULOS: Record<keyof Colunas, string[]> = {
  nome: ['produto', 'nome', 'item', 'artigo'],
  qtd: ['quantidade', 'qtd', 'qtd.', 'em casa'],
  minimo: ['minimo', 'min', 'min.', 'stock minimo'],
  unidade: ['unidade', 'un', 'un.', 'medida'],
  cat: ['categoria', 'tipo'],
  loja: ['loja', 'supermercado'],
  link: ['link', 'url', 'endereco', 'site'],
  preco: ['preco', 'valor'],
}
type Colunas = { nome: number; qtd: number; minimo: number; unidade: number; cat: number; loja: number; link: number; preco: number }

const letrasParaColuna = (ref: string) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

const porNome = (raiz: Document | Element, nome: string) => [...raiz.getElementsByTagNameNS('*', nome)]

export function lerFolhaXlsx(bytes: Uint8Array): string[][] {
  let total = 0
  const zip = unzipSync(new Uint8Array(bytes), {
    filter: (f) => {
      if (!/^(xl\/workbook\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/sharedStrings\.xml|xl\/worksheets\/[^/]+\.xml)$/.test(f.name)) return false
      total += f.originalSize
      if (total > MAX_DESCOMPRIMIDO) throw new Error('O ficheiro é demasiado grande.')
      return true
    },
  })
  const xml = (nome: string) => (zip[nome] ? new DOMParser().parseFromString(new TextDecoder().decode(zip[nome]), 'application/xml') : null)
  const partilhadas = porNome(xml('xl/sharedStrings.xml') ?? new Document(), 'si').map((si) => porNome(si, 't').map((t) => t.textContent ?? '').join(''))

  // a primeira folha do livro, que pode não ser a sheet1.xml
  const primeira = porNome(xml('xl/workbook.xml') ?? new Document(), 'sheet')[0]
  const rid = primeira?.getAttribute('r:id')
  const relacao = rid ? porNome(xml('xl/_rels/workbook.xml.rels') ?? new Document(), 'Relationship').find((r) => r.getAttribute('Id') === rid) : undefined
  const alvo = relacao?.getAttribute('Target')?.replace(/^\/?(xl\/)?/, 'xl/')
  const folha = xml(alvo ?? '') ?? xml('xl/worksheets/sheet1.xml')
  if (!folha) throw new Error('Não encontrei nenhuma folha neste ficheiro.')

  return porNome(folha, 'row').slice(0, MAX_LINHAS + 20).map((linha) => {
    const celulas: string[] = []
    for (const c of porNome(linha, 'c')) {
      const col = letrasParaColuna(c.getAttribute('r') ?? 'A1')
      const tipo = c.getAttribute('t')
      const v = porNome(c, 'v')[0]?.textContent ?? ''
      const texto = tipo === 's' ? partilhadas[Number(v)] ?? '' : tipo === 'inlineStr' ? porNome(c, 't').map((t) => t.textContent ?? '').join('') : v
      if (col >= 0 && col < 50) celulas[col] = texto
    }
    return Array.from(celulas, (x) => x ?? '')
  })
}

export function lerFolhaCsv(texto: string): string[][] {
  const limpo = texto.replace(/^﻿/, '')
  const primeira = limpo.split(/\r?\n/, 1)[0]
  const sep = (primeira.match(/;/g)?.length ?? 0) >= (primeira.match(/,/g)?.length ?? 0) ? ';' : ','
  const linhas: string[][] = []
  let linha: string[] = []
  let campo = ''
  let aspas = false
  for (let i = 0; i < limpo.length; i += 1) {
    const c = limpo[i]
    if (aspas) {
      if (c === '"' && limpo[i + 1] === '"') { campo += '"'; i += 1 } else if (c === '"') aspas = false
      else campo += c
    } else if (c === '"') aspas = true
    else if (c === sep) { linha.push(campo); campo = '' } else if (c === '\n') { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); linha = []; campo = '' } else campo += c
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha) }
  return linhas
}

function numeroInteiro(v: string): number | undefined {
  const n = Number(v.trim().replace(',', '.'))
  return v.trim() && Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined
}

function lerPrecoDaCelula(v: string): number | null {
  const t = v.trim()
  // o Excel guarda 1,2 como 1.2000000000000002
  return lerValor(/^\d+\.\d{3,}$/.test(t) ? Number(t).toFixed(2) : t)
}

export type ResultadoFolha = { produtos: ProdutoImportado[]; ignoradas: number; linksRecusados: number }

export function produtosDaFolha(linhas: string[][]): ResultadoFolha {
  const titulo = (c: string) => normalizar(c ?? '').trim()
  const iTitulos = linhas.slice(0, 20).findIndex((l) => l.some((c) => TITULOS.nome.includes(titulo(c))))
  if (iTitulos < 0) throw new Error('Não encontrei uma coluna «Produto». Usa a folha modelo, com os títulos na primeira linha.')
  const cabecalho = linhas[iTitulos].map(titulo)
  const coluna = (k: keyof Colunas) => cabecalho.findIndex((c) => TITULOS[k].includes(c))
  const col: Colunas = { nome: coluna('nome'), qtd: coluna('qtd'), minimo: coluna('minimo'), unidade: coluna('unidade'), cat: coluna('cat'), loja: coluna('loja'), link: coluna('link'), preco: coluna('preco') }
  const celula = (l: string[], i: number) => (i >= 0 ? (l[i] ?? '').replace(/^'/, '').trim() : '')

  const produtos: ProdutoImportado[] = []
  let ignoradas = 0
  let linksRecusados = 0
  for (const l of linhas.slice(iTitulos + 1)) {
    if (!l.some((c) => c?.trim())) continue
    const nome = celula(l, col.nome)
    if (!nome || produtos.length >= MAX_LINHAS) { ignoradas += 1; continue }
    const textoCat = normalizar(celula(l, col.cat))
    const textoLink = celula(l, col.link)
    const validado = textoLink ? validarLink(textoLink) : null
    if (validado && 'erro' in validado) linksRecusados += 1
    produtos.push({
      nome,
      qtd: numeroInteiro(celula(l, col.qtd)),
      minimo: numeroInteiro(celula(l, col.minimo)),
      ...(celula(l, col.unidade) ? { unidade: celula(l, col.unidade) } : {}),
      cat: CATEGORIAS.find((c) => normalizar(c.nome) === textoCat || c.id === textoCat)?.id ?? '',
      loja: celula(l, col.loja),
      link: validado && 'link' in validado ? validado.link : '',
      preco: lerPrecoDaCelula(celula(l, col.preco)),
    })
  }
  return { produtos, ignoradas, linksRecusados }
}

export async function lerProdutosDeFicheiro(ficheiro: File): Promise<ResultadoFolha> {
  if (ficheiro.size > MAX_FICHEIRO) throw new Error('O ficheiro é demasiado grande.')
  const nome = ficheiro.name.toLowerCase()
  if (nome.endsWith('.csv') || nome.endsWith('.txt')) return produtosDaFolha(lerFolhaCsv(await ficheiro.text()))
  if (!nome.endsWith('.xlsx')) throw new Error('Usa um ficheiro .xlsx ou .csv. Os .xls antigos têm de ser guardados primeiro como .xlsx.')
  try {
    return produtosDaFolha(lerFolhaXlsx(new Uint8Array(await ficheiro.arrayBuffer())))
  } catch (e) {
    if (e instanceof Error && /Produto|folha|grande/.test(e.message)) throw e
    throw new Error('Não consegui ler este ficheiro. Confirma que é um Excel válido.')
  }
}

// O Excel abre isto diretamente. O apóstrofo impede que um nome seja tratado como fórmula.
const celulaCsv = (v: string) => {
  const seguro = /^[=+\-@]/.test(v) ? `'${v}` : v
  return /[;"\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro
}

export function folhaDeProdutos(lista: Lista, precoDe: (nome: string) => number | null | undefined): string {
  const conhecidos = produtosConhecidos(lista)
  const linhas = (lista.despensa ?? []).map((x) => {
    const p = conhecidos.find((c) => normalizar(c.name) === normalizar(x.name))
    const preco = precoDe(x.name)
    return [x.name, x.qtd === undefined ? '' : String(x.qtd), x.minimo === undefined ? '' : String(x.minimo), x.unidade ?? '', CATEGORIAS.find((c) => c.id === x.cat)?.nome ?? '', p?.store ?? '', p?.link ?? '', preco ? (preco / 100).toFixed(2).replace('.', ',') : '']
  })
  return `﻿${[['Produto', 'Quantidade', 'Mínimo', 'Unidade', 'Categoria', 'Loja', 'Link', 'Preço'], ...linhas].map((l) => l.map(celulaCsv).join(';')).join('\r\n')}\r\n`
}
