import { validarApagao, type PlanoApagao } from './apagao'
import { validarOrcamento, validarPrendas, type OrcamentoPrendas, type Prenda } from './prendas'
import { juntarListas, mesmaLista } from './juntar'

export const LOJAS = [
  { id: 'normal', nome: 'Sem indicar' },
  { id: 'continente', nome: 'Continente' },
  { id: 'mercadona', nome: 'Mercadona' },
]

export const CATEGORIAS = [
  { id: 'frescos', nome: 'Frescos' },
  { id: 'padaria', nome: 'Padaria' },
  { id: 'mercearia', nome: 'Mercearia' },
  { id: 'congelados', nome: 'Congelados' },
  { id: 'higiene', nome: 'Higiene' },
  { id: 'casa', nome: 'Casa' },
  { id: 'outros', nome: 'Outros' },
]

// a ordem importa: ganha o primeiro grupo que coincidir
const PALAVRAS: [string, string[]][] = [
  ['congelados', ['congelad', 'gelado', 'gelados', 'pizza']],
  ['padaria', ['pao', 'broa', 'croissant', 'bolo', 'tosta', 'baguete', 'bolachas']],
  ['higiene', ['champu', 'sabao', 'gel de banho', 'pasta de dentes', 'escova', 'desodorizante', 'papel higienico', 'fralda', 'creme', 'absorvente']],
  ['casa', ['detergente', 'lixivia', 'sacos', 'esponja', 'papel de cozinha', 'velas', 'pilhas', 'toalhas de papel']],
  ['mercearia', ['arroz', 'massa', 'esparguete', 'atum', 'grao', 'feijao', 'azeite', 'oleo', 'sal', 'acucar', 'cafe', 'cha', 'cereais', 'farinha', 'mel', 'manteiga de amendoim', 'molho', 'vinagre']],
  ['frescos', ['leite', 'iogurte', 'queijo', 'manteiga', 'ovos', 'ovo', 'frango', 'carne', 'peixe', 'fruta', 'maca', 'banana', 'tomate', 'alface', 'cebola', 'batata', 'cenoura', 'legumes', 'salada', 'sumo', 'agua']],
]

export type ItemLista = { id: string; name: string; qty: string; cat: string; store?: string; done: boolean; at: number; doneAt: number }
export type Produto = { name: string; qty: string; cat: string; store: string; vezes: number; at: number; link?: string }
export type Compra = { id: string; date: string; amount: number; store: string; note: string; at: number }
export type Mes = { items: ItemLista[]; buys: Compra[] }
// qtd é o que há em casa; ao chegar a minimo (0, se não houver) o produto vai para a lista
export type ItemDespensa = { id: string; name: string; cat: string; tem: boolean; at: number; qtd?: number; minimo?: number; unidade?: string }

// Unidade em que se conta o produto na despensa (o que vier de uma folha e não estiver aqui também é aceite)
export const UNIDADES = ['un.', 'kg', 'g', 'L', 'ml', 'pacote', 'embalagem', 'lata', 'garrafa', 'frasco', 'caixa', 'rolo', 'saco', 'dúzia']
export const limparUnidade = (u: unknown) => (typeof u === 'string' ? u.replace(/\s+/g, ' ').trim().slice(0, 15) : '')
// `removida` guarda o nome para as compras já registadas
export type Loja = { id: string; nome: string; removida?: boolean }
export type Receita = { id: string; nome: string; ingredientes: string[] }
// o id é «data|momento», para os dois computadores escreverem sempre sobre a mesma refeição
export type RefeicaoEmenta = { id: string; data: string; momento: 'almoco' | 'jantar'; texto: string }
export type Lista = { months: Record<string, Mes>; updatedAt: number; produtos?: Produto[]; despensa?: ItemDespensa[]; lojas?: Loja[]; receitas?: Receita[]; ementa?: RefeicaoEmenta[]; apagao?: PlanoApagao; evitar?: IngredienteEvitado[]; prendas?: Prenda[]; prendasOrcamento?: OrcamentoPrendas }

/** Ingrediente de que a casa não gosta: fica fora da ementa, das compras da ementa e das sugestões da IA. */
export type IngredienteEvitado = { nome: string; /** Quem não gosta; sem valor, são os dois. */ quem?: QuemNaoGosta }
export type QuemNaoGosta = 'Fábio' | 'Marta'
export const QUEM_NAO_GOSTA: QuemNaoGosta[] = ['Fábio', 'Marta']

export const LISTA_VAZIA: Lista = { months: {}, updatedAt: 0 }
export const MES_VAZIO: Mes = { items: [], buys: [] }

export function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export function adivinharCategoria(nome: string): string {
  const k = normalizar(nome)
  return PALAVRAS.find(([, palavras]) => palavras.some((p) => k.includes(p)))?.[0] ?? 'outros'
}

// aceita 12,50 · 12.50 · 1.234,56 · 12 € e devolve cêntimos
export function lerValor(v: string): number | null {
  let s = v.replace(/[€\s ]/g, '')
  if (!s || !/^[0-9.,]+$/.test(s)) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  if (!/^\d*\.?\d{0,2}$/.test(s)) return null
  const n = Number(s)
  if (!Number.isFinite(n) || n <= 0 || n > 100000) return null
  return Math.round(n * 100)
}

const EUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' })

export function formatarEuros(centimos: number): string {
  return EUR.format(centimos / 100)
}

export function mesDe(lista: Lista, chave: string): Mes {
  return lista.months[chave] ?? MES_VAZIO
}

function comMes(lista: Lista, chave: string, mes: Mes): Lista {
  const months = { ...lista.months }
  if (mes.items.length || mes.buys.length) months[chave] = mes
  else delete months[chave]
  return { ...lista, months }
}

export type Novo = { id: string; agora: number }

// Junta o que está guardado com o que já passou pelas listas, porque os itens retirados desaparecem dos meses.
export function produtosConhecidos(lista: Lista): Produto[] {
  const porNome = new Map((lista.produtos ?? []).map((p) => [normalizar(p.name), p]))
  for (const mes of Object.values(lista.months)) {
    for (const x of mes.items) {
      const k = normalizar(x.name)
      if (!porNome.has(k)) porNome.set(k, { name: x.name, qty: x.qty, cat: x.cat, store: x.store ?? '', vezes: 1, at: x.at })
    }
  }
  return [...porNome.values()].sort((a, b) => b.vezes - a.vezes || b.at - a.at)
}

export function produtosHabituais(lista: Lista, chave: string, maximo = 12): Produto[] {
  const pendentes = new Set(mesDe(lista, chave).items.filter((x) => !x.done).map((x) => normalizar(x.name)))
  return produtosConhecidos(lista).filter((p) => !pendentes.has(normalizar(p.name))).slice(0, maximo)
}

function lembrarProduto(lista: Lista, item: ItemLista): Lista {
  const k = normalizar(item.name)
  const conhecidos = produtosConhecidos(lista)
  const antes = conhecidos.find((p) => normalizar(p.name) === k)
  const produto: Produto = { name: item.name, qty: item.qty || antes?.qty || '', cat: item.cat, store: item.store || antes?.store || '', vezes: (antes?.vezes ?? 0) + 1, at: item.at, ...(antes?.link ? { link: antes.link } : {}) }
  return { ...lista, produtos: [produto, ...conhecidos.filter((p) => normalizar(p.name) !== k)] }
}

export function definirLink(lista: Lista, nome: string, link: string): Lista {
  const k = normalizar(nome)
  const conhecidos = produtosConhecidos(lista)
  const naDespensa = lista.despensa?.find((x) => normalizar(x.name) === k)
  // um produto que só está na despensa ainda não é conhecido: o link cria-o
  if (link && naDespensa && !conhecidos.some((p) => normalizar(p.name) === k)) {
    return { ...lista, produtos: [...conhecidos, { name: naDespensa.name, qty: '', cat: naDespensa.cat, store: '', vezes: 0, at: naDespensa.at, link }] }
  }
  const produtos = conhecidos.map((p) => {
    if (normalizar(p.name) !== k) return p
    const { link: _antigo, ...resto } = p
    return link ? { ...resto, link } : resto
  })
  return { ...lista, produtos }
}

export function adicionarItem(lista: Lista, chave: string, nome: string, qty: string, cat: string, novo: Novo, loja = ''): { lista: Lista; repetido: string | null } {
  const limpo = nome.replace(/\s+/g, ' ').trim().slice(0, 60)
  if (!limpo) return { lista, repetido: null }
  const quantidade = qty.replace(/\s+/g, ' ').trim().slice(0, 14)
  const mes = mesDe(lista, chave)
  const existente = mes.items.find((x) => !x.done && normalizar(x.name) === normalizar(limpo))
  if (existente) {
    const items = mes.items.map((x) => (x === existente && quantidade && !x.qty ? { ...x, qty: quantidade } : x))
    return { lista: comMes(lista, chave, { ...mes, items }), repetido: existente.name }
  }
  const conhecido = produtosConhecidos(lista).find((p) => normalizar(p.name) === normalizar(limpo))
  const categoria = CATEGORIAS.some((c) => c.id === cat) ? cat : conhecido?.cat ?? adivinharCategoria(limpo)
  const store = loja.replace(/\s+/g, ' ').trim().slice(0, 30) || conhecido?.store || ''
  const item: ItemLista = { id: novo.id, name: limpo, qty: quantidade || conhecido?.qty || '', cat: categoria, store, done: false, at: novo.agora, doneAt: 0 }
  return { lista: comMes(lembrarProduto(lista, item), chave, { ...mes, items: [...mes.items, item] }), repetido: null }
}

export function alternarItem(lista: Lista, chave: string, id: string, agora: number): Lista {
  const mes = mesDe(lista, chave)
  const alterada = comMes(lista, chave, {
    ...mes,
    items: mes.items.map((x) => (x.id === id ? { ...x, done: !x.done, doneAt: x.done ? 0 : agora } : x)),
  })
  const item = mes.items.find((x) => x.id === id)
  return item ? sincronizarComprado(alterada, item, !item.done, agora) : alterada
}

// ── Despensa ──

// O que se compra passa a estar em casa, mesmo que ainda não estivesse na despensa
function sincronizarComprado(lista: Lista, item: ItemLista, comprado: boolean, agora: number): Lista {
  const despensa = lista.despensa ?? []
  const k = normalizar(item.name)
  if (despensa.some((x) => normalizar(x.name) === k)) {
    // "2" na lista conta como 2 unidades; "1 kg" ou vazio conta como 1
    const unidades = /^\d+$/.test(item.qty) ? Number(item.qty) : 1
    return {
      ...lista,
      despensa: despensa.map((x) => {
        if (normalizar(x.name) !== k) return x
        if (x.qtd === undefined) return { ...x, tem: comprado }
        const qtd = Math.max(0, x.qtd + (comprado ? unidades : -unidades))
        return { ...x, qtd, tem: qtd > 0 }
      }),
    }
  }
  if (!comprado) return lista
  return { ...lista, despensa: [...despensa, { id: `d-${item.id}`, name: item.name, cat: item.cat, tem: true, at: agora }] }
}

export function estaNaLista(lista: Lista, chave: string, nome: string): boolean {
  const k = normalizar(nome)
  return mesDe(lista, chave).items.some((x) => !x.done && normalizar(x.name) === k)
}

export function adicionarDespensa(lista: Lista, nome: string, cat: string, novo: Novo, tem = true, contagem: { qtd?: number; minimo?: number; unidade?: string } = {}): { lista: Lista; repetido: string | null } {
  const limpo = nome.replace(/\s+/g, ' ').trim().slice(0, 60)
  if (!limpo) return { lista, repetido: null }
  const despensa = lista.despensa ?? []
  const existente = despensa.find((x) => normalizar(x.name) === normalizar(limpo))
  if (existente) return { lista, repetido: existente.name }
  const conhecido = produtosConhecidos(lista).find((p) => normalizar(p.name) === normalizar(limpo))
  const categoria = CATEGORIAS.some((c) => c.id === cat) ? cat : conhecido?.cat ?? adivinharCategoria(limpo)
  const item: ItemDespensa = { id: novo.id, name: limpo, cat: categoria, tem, at: novo.agora, ...(contagem.minimo !== undefined ? { minimo: contagem.minimo } : {}), ...(limparUnidade(contagem.unidade) ? { unidade: limparUnidade(contagem.unidade) } : {}) }
  const comItem = { ...lista, despensa: [...despensa, item] }
  if (contagem.qtd === undefined) return { lista: comItem, repetido: null }
  return { lista: definirQuantidade(comItem, novo.id, contagem.qtd, chaveDoMes(novo.agora), novo).lista, repetido: null }
}

const chaveDoMes = (agora: number) => {
  const d = new Date(agora)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const estaAAcabar = (x: ItemDespensa) => x.qtd !== undefined && x.qtd > 0 && x.qtd <= (x.minimo ?? 0)

// Baixar até ao mínimo põe o produto na lista, sem o repetir. Subir não o tira: pode ser para comprar mais.
export function definirQuantidade(lista: Lista, id: string, valor: number, chave: string, novo: Novo): { lista: Lista; foiParaLista: boolean } {
  const item = lista.despensa?.find((x) => x.id === id)
  if (!item) return { lista, foiParaLista: false }
  const qtd = Math.max(0, Math.floor(valor))
  const alterada = { ...lista, despensa: (lista.despensa ?? []).map((x) => (x.id === id ? { ...x, qtd, tem: qtd > 0 } : x)) }
  const baixou = item.qtd === undefined || qtd < item.qtd
  if (!baixou || qtd > (item.minimo ?? 0) || estaNaLista(alterada, chave, item.name)) return { lista: alterada, foiParaLista: false }
  return { lista: porNaLista(alterada, id, chave, novo), foiParaLista: true }
}

// Definir um mínimo acima do que há também pede para comprar. Vazio volta a só avisar ao acabar.
export function definirMinimo(lista: Lista, id: string, minimo: number | undefined, chave: string, novo: Novo): { lista: Lista; foiParaLista: boolean } {
  const item = lista.despensa?.find((x) => x.id === id)
  if (!item) return { lista, foiParaLista: false }
  const { minimo: _antigo, ...resto } = item
  const atualizado: ItemDespensa = minimo === undefined ? resto : { ...resto, minimo: Math.max(0, Math.floor(minimo)) }
  const alterada = { ...lista, despensa: (lista.despensa ?? []).map((x) => (x.id === id ? atualizado : x)) }
  if (atualizado.qtd === undefined || atualizado.qtd > (atualizado.minimo ?? 0) || estaNaLista(alterada, chave, item.name)) return { lista: alterada, foiParaLista: false }
  return { lista: porNaLista(alterada, id, chave, novo), foiParaLista: true }
}

export function definirUnidade(lista: Lista, id: string, unidade: string): Lista {
  const limpa = limparUnidade(unidade)
  return {
    ...lista,
    despensa: (lista.despensa ?? []).map((x) => {
      if (x.id !== id) return x
      const { unidade: _antiga, ...resto } = x
      return limpa ? { ...resto, unidade: limpa } : resto
    }),
  }
}

// ── Lojas ──

const limparLoja = (nome: string) => nome.replace(/\s+/g, ' ').trim().slice(0, 30)
const lojasDe = (lista: Lista): Loja[] => lista.lojas ?? LOJAS.filter((l) => l.id !== 'normal')
export const lojasAtivas = (lista: Lista): Loja[] => lojasDe(lista).filter((l) => !l.removida)
export const nomeDaLoja = (lista: Lista, id: string) => lojasDe(lista).find((l) => l.id === id)?.nome ?? 'Sem indicar'

export function adicionarLoja(lista: Lista, nome: string, novo: Novo): { lista: Lista; repetida: string | null } {
  const limpo = limparLoja(nome)
  if (!limpo) return { lista, repetida: null }
  const lojas = lojasDe(lista)
  const existente = lojas.find((l) => normalizar(l.nome) === normalizar(limpo))
  if (existente && !existente.removida) return { lista, repetida: existente.nome }
  if (existente) return { lista: { ...lista, lojas: lojas.map((l) => (l === existente ? { id: l.id, nome: l.nome } : l)) }, repetida: null }
  return { lista: { ...lista, lojas: [...lojas, { id: novo.id, nome: limpo }] }, repetida: null }
}

function trocarNomeLoja(lista: Lista, antigo: string, novoNome: string): Lista {
  const k = normalizar(antigo)
  const months: Record<string, Mes> = {}
  for (const [chave, mes] of Object.entries(lista.months)) {
    months[chave] = { ...mes, items: mes.items.map((x) => (normalizar(x.store ?? '') === k ? { ...x, store: novoNome } : x)) }
  }
  return { ...lista, months, produtos: produtosConhecidos(lista).map((p) => (normalizar(p.store) === k ? { ...p, store: novoNome } : p)) }
}

export function renomearLoja(lista: Lista, id: string, nome: string): { lista: Lista; repetida: string | null } {
  const limpo = limparLoja(nome)
  const lojas = lojasDe(lista)
  const loja = lojas.find((l) => l.id === id)
  if (!limpo || !loja) return { lista, repetida: null }
  const outra = lojasAtivas(lista).find((l) => l.id !== id && normalizar(l.nome) === normalizar(limpo))
  if (outra) return { lista, repetida: outra.nome }
  return { lista: { ...trocarNomeLoja(lista, loja.nome, limpo), lojas: lojas.map((l) => (l.id === id ? { ...l, nome: limpo } : l)) }, repetida: null }
}

export function removerLoja(lista: Lista, id: string): Lista {
  const lojas = lojasDe(lista)
  const loja = lojas.find((l) => l.id === id)
  if (!loja) return lista
  return { ...trocarNomeLoja(lista, loja.nome, ''), lojas: lojas.map((l) => (l.id === id ? { ...l, removida: true } : l)) }
}

export function definirLojaProduto(lista: Lista, nome: string, loja: string): Lista {
  const k = normalizar(nome)
  const conhecidos = produtosConhecidos(lista)
  const months: Record<string, Mes> = {}
  for (const [chave, mes] of Object.entries(lista.months)) {
    months[chave] = { ...mes, items: mes.items.map((x) => (!x.done && normalizar(x.name) === k ? { ...x, store: loja } : x)) }
  }
  const item = lista.despensa?.find((x) => normalizar(x.name) === k)
  if (loja && item && !conhecidos.some((p) => normalizar(p.name) === k)) {
    return { ...lista, months, produtos: [...conhecidos, { name: item.name, qty: '', cat: item.cat, store: loja, vezes: 0, at: item.at }] }
  }
  return { ...lista, months, produtos: conhecidos.map((p) => (normalizar(p.name) === k ? { ...p, store: loja } : p)) }
}

// ── Carregar produtos de uma folha ──

export type ProdutoImportado = { nome: string; qtd?: number; minimo?: number; unidade?: string; cat: string; loja: string; link: string; preco: number | null }

// O que vier vazio na folha não apaga o que já está guardado
export function importarProdutos(lista: Lista, linhas: ProdutoImportado[], chave: string, novo: () => Novo): { lista: Lista; novos: number; atualizados: number; paraLista: number } {
  let atual = lista
  let novos = 0
  let atualizados = 0
  let paraLista = 0
  for (const p of linhas) {
    const k = normalizar(p.nome.replace(/\s+/g, ' ').trim())
    let item = atual.despensa?.find((x) => normalizar(x.name) === k)
    if (item) atualizados += 1
    else {
      atual = adicionarDespensa(atual, p.nome, p.cat || 'auto', novo()).lista
      item = atual.despensa?.find((x) => normalizar(x.name) === k)
      if (!item) continue
      novos += 1
    }
    const id = item.id
    if (p.cat) atual = { ...atual, despensa: atual.despensa?.map((x) => (x.id === id ? { ...x, cat: p.cat } : x)) }
    if (limparUnidade(p.unidade)) atual = definirUnidade(atual, id, p.unidade ?? '')
    if (p.minimo !== undefined) {
      const r = definirMinimo(atual, id, p.minimo, chave, novo())
      atual = r.lista
      if (r.foiParaLista) paraLista += 1
    }
    if (p.qtd !== undefined) {
      const r = definirQuantidade(atual, id, p.qtd, chave, novo())
      atual = r.lista
      if (r.foiParaLista) paraLista += 1
    }
    if (p.loja) {
      atual = adicionarLoja(atual, p.loja, novo()).lista
      atual = definirLojaProduto(atual, p.nome.trim(), limparLoja(p.loja))
    }
    if (p.link) atual = definirLink(atual, p.nome.trim(), p.link)
  }
  return { lista: atual, novos, atualizados, paraLista }
}

export const porComprar = (lista: Lista, chave: string) => mesDe(lista, chave).items.filter((x) => !x.done).length

export function removerDespensa(lista: Lista, id: string): Lista {
  return { ...lista, despensa: (lista.despensa ?? []).filter((x) => x.id !== id) }
}

export function porNaLista(lista: Lista, id: string, chave: string, novo: Novo): Lista {
  const item = lista.despensa?.find((x) => x.id === id)
  return item ? adicionarItem(lista, chave, item.name, '', item.cat, novo).lista : lista
}

// Acabou: vai para a lista. Voltou a haver: sai do que estava por comprar.
export function marcarDespensa(lista: Lista, id: string, tem: boolean, chave: string, novo: Novo): Lista {
  const item = lista.despensa?.find((x) => x.id === id)
  if (!item) return lista
  // com contagem, acabar é ficar a zero e voltar a haver é ter pelo menos um
  const qtd = item.qtd === undefined ? undefined : tem ? Math.max(item.qtd, 1) : 0
  const alterada = { ...lista, despensa: (lista.despensa ?? []).map((x) => (x.id === id ? { ...x, tem, ...(qtd === undefined ? {} : { qtd }) } : x)) }
  if (!tem) return porNaLista(alterada, id, chave, novo)
  const mes = mesDe(alterada, chave)
  const k = normalizar(item.name)
  return comMes(alterada, chave, { ...mes, items: mes.items.filter((x) => x.done || normalizar(x.name) !== k) })
}

export function removerItem(lista: Lista, chave: string, id: string): Lista {
  const mes = mesDe(lista, chave)
  return comMes(lista, chave, { ...mes, items: mes.items.filter((x) => x.id !== id) })
}

export function limparComprados(lista: Lista, chave: string): Lista {
  const mes = mesDe(lista, chave)
  return comMes(lista, chave, { ...mes, items: mes.items.filter((x) => !x.done) })
}

export function trazerDoMesAnterior(lista: Lista, chave: string, anterior: string, novoId: () => string, agora: number): { lista: Lista; trazidos: number } {
  const mes = mesDe(lista, chave)
  const existentes = new Set(mes.items.map((x) => normalizar(x.name)))
  const novos = mesDe(lista, anterior).items
    .filter((x) => !x.done && !existentes.has(normalizar(x.name)))
    .map((x) => ({ ...x, id: novoId(), done: false, at: agora, doneAt: 0 }))
  if (!novos.length) return { lista, trazidos: 0 }
  return { lista: comMes(lista, chave, { ...mes, items: [...mes.items, ...novos] }), trazidos: novos.length }
}

export function registarCompra(lista: Lista, chave: string, dados: { date: string; amount: number; store: string; note: string; removerComprados: boolean }, novo: Novo): Lista {
  const mes = mesDe(lista, chave)
  const compra: Compra = { id: novo.id, date: dados.date, amount: dados.amount, store: dados.store, note: dados.note.replace(/\s+/g, ' ').trim().slice(0, 60), at: novo.agora }
  return comMes(lista, chave, {
    items: dados.removerComprados ? mes.items.filter((x) => !x.done) : mes.items,
    buys: [...mes.buys, compra],
  })
}

export function removerCompra(lista: Lista, chave: string, id: string): Lista {
  const mes = mesDe(lista, chave)
  return comMes(lista, chave, { ...mes, buys: mes.buys.filter((b) => b.id !== id) })
}

export function repor(lista: Lista, chave: string, mes: Mes): Lista {
  return comMes(lista, chave, mes)
}

export function textoDaLista(mes: Mes, titulo: string): string {
  const pendentes = mes.items.filter((x) => !x.done)
  if (!pendentes.length) return ''
  const linhas = [`Lista de compras: ${titulo}`, '']
  for (const c of CATEGORIAS) {
    const itens = pendentes.filter((x) => x.cat === c.id)
    if (!itens.length) continue
    linhas.push(c.nome, ...itens.map((x) => `• ${x.name}${x.qty ? ` (${x.qty})` : ''}${x.store ? ` · ${x.store}` : ''}`), '')
  }
  return linhas.join('\n').trim()
}

export type LinhaImportada = { nome: string; qty: string; loja: string; cat: string }

// Lê o texto exportado ou uma lista escrita à mão: uma por linha, ou separada por vírgulas.
// Formato de cada produto: Nome (quantidade) · Loja. A quantidade e a loja são opcionais.
export function lerTextoLista(texto: string): LinhaImportada[] {
  const r: LinhaImportada[] = []
  let cat = 'auto'
  for (const bruta of texto.split(/\r?\n/)) {
    const linha = bruta.trim()
    if (!linha || /^lista de compras\b/i.test(linha)) continue
    const grupo = CATEGORIAS.find((c) => normalizar(c.nome) === normalizar(linha.replace(/:$/, '')))
    if (grupo) {
      cat = grupo.id
      continue
    }
    const comMarca = /^([-*•]|\d+[.)])\s+/.test(linha)
    const limpa = linha.replace(/^([-*•]|\d+[.)])\s+/, '')
    for (const parte of comMarca ? [limpa] : limpa.split(',')) {
      const m = parte.trim().match(/^(.*?)(?:\s*\(([^)]*)\))?(?:\s*·\s*(.+))?$/)
      const nome = m?.[1].trim() ?? ''
      if (nome) r.push({ nome, qty: m?.[2]?.trim() ?? '', loja: m?.[3]?.trim() ?? '', cat })
    }
  }
  return r
}

export function importarLinhas(lista: Lista, chave: string, linhas: LinhaImportada[], novo: () => Novo): { lista: Lista; adicionados: number; repetidos: number } {
  let atual = lista
  let adicionados = 0
  let repetidos = 0
  for (const l of linhas) {
    const r = adicionarItem(atual, chave, l.nome, l.qty, l.cat, novo(), l.loja)
    atual = r.lista
    if (r.repetido) repetidos += 1
    else adicionados += 1
  }
  return { lista: atual, adicionados, repetidos }
}

// Só aceita o que tem a forma esperada: os dados vêm da nuvem ou de uma cópia local.
export function validarLista(v: unknown): Lista | null {
  if (!v || typeof v !== 'object') return null
  const { months, updatedAt, produtos, despensa, lojas, receitas, ementa, apagao, evitar, prendas, prendasOrcamento } = v as Partial<Lista>
  const plano = validarApagao(apagao)
  const prendasValidas = validarPrendas(prendas)
  const orcamentoValido = validarOrcamento(prendasOrcamento)
  if (!months || typeof months !== 'object') return null
  const limpos: Record<string, Mes> = {}
  for (const [k, m] of Object.entries(months)) {
    if (!/^\d{4}-\d{2}$/.test(k) || !m || typeof m !== 'object') continue
    limpos[k] = {
      items: Array.isArray(m.items) ? m.items.filter((x) => x && typeof x.name === 'string' && typeof x.id === 'string') : [],
      buys: Array.isArray(m.buys) ? m.buys.filter((b) => b && typeof b.id === 'string' && Number(b.amount) > 0) : [],
    }
  }
  const validos = Array.isArray(produtos) ? produtos.filter((p) => p && typeof p.name === 'string') : undefined
  const naDespensa = Array.isArray(despensa)
    ? despensa.filter((x) => x && typeof x.name === 'string' && typeof x.id === 'string').map((x) => {
      const { qtd, minimo, unidade, ...resto } = x
      return {
        ...resto,
        ...(limparUnidade(unidade) ? { unidade: limparUnidade(unidade) } : {}),
        cat: CATEGORIAS.some((c) => c.id === x.cat) ? x.cat : 'outros',
        tem: x.tem !== false,
        ...(Number(qtd) >= 0 && qtd !== undefined && qtd !== null ? { qtd: Number(qtd) } : {}),
        ...(Number(minimo) >= 0 && minimo !== undefined && minimo !== null ? { minimo: Number(minimo) } : {}),
      }
    })
    : undefined
  return { months: limpos, updatedAt: Number(updatedAt) || 0, ...(validos ? { produtos: validos } : {}), ...(naDespensa ? { despensa: naDespensa } : {}), ...(Array.isArray(lojas) ? { lojas: lojas.filter((l) => l && typeof l.id === 'string' && typeof l.nome === 'string') } : {}), ...(Array.isArray(receitas) ? { receitas: receitas.filter((r) => r && typeof r.id === 'string' && typeof r.nome === 'string' && Array.isArray(r.ingredientes)) } : {}), ...(Array.isArray(ementa) ? { ementa: ementa.filter((r) => r && typeof r.id === 'string' && typeof r.texto === 'string' && typeof r.data === 'string') } : {}), ...(plano ? { apagao: plano } : {}), ...(Array.isArray(evitar) ? { evitar: evitar.filter((x) => x && typeof x.nome === 'string' && x.nome.trim()).map((x) => (QUEM_NAO_GOSTA.includes(x.quem as QuemNaoGosta) ? { nome: x.nome, quem: x.quem } : { nome: x.nome })) } : {}), ...(prendasValidas ? { prendas: prendasValidas } : {}), ...(orcamentoValido ? { prendasOrcamento: orcamentoValido } : {}) }
}

// ── Guardar na conta ──

export type RemoteLista = {
  ler(): Promise<unknown>
  // lança ConflitoGravacao se outro computador gravou entre a leitura e esta gravação
  gravar(lista: Lista): Promise<void>
}

export class ConflitoGravacao extends Error {}

export type EstadoLista = 'guardada' | 'aGuardar' | 'porEnviar'

type Armazem = { getItem(k: string): string | null; setItem(k: string, v: string): void }

export type ListaStore = {
  obter(): Lista
  alterar(f: (l: Lista) => Lista): void
  carregar(): Promise<void>
  // ao mudar de lista (entrar ou sair de uma partilha): junta tudo, sem tratar o que falta como apagado
  esquecerBase(): void
  estado(): EstadoLista
  versao(): number
  subscrever(f: () => void): () => void
}

export function criarListaStore(remote: RemoteLista, storage: Armazem, uid: string, agora: () => number = Date.now): ListaStore {
  const chave = `dv2:${uid}:compras`
  let lista = LISTA_VAZIA
  let porEnviar = false
  let aEnviar = false
  let versao = 0
  // o último estado igual nos dois lados; serve para saber o que cada um alterou depois
  let base: Lista = LISTA_VAZIA
  const ouvintes = new Set<() => void>()

  try {
    const guardado = JSON.parse(storage.getItem(chave) ?? 'null') as { lista?: unknown; porEnviar?: unknown; base?: unknown } | null
    lista = validarLista(guardado?.lista) ?? LISTA_VAZIA
    porEnviar = guardado?.porEnviar === true
    // cópias antigas não têm base: sem nada por enviar, a lista é a base; com algo por enviar, junta-se tudo
    base = validarLista(guardado?.base) ?? (porEnviar ? LISTA_VAZIA : lista)
  } catch {
    // cópia local corrompida: a nuvem repõe a lista
  }

  function guardarLocal() {
    try {
      storage.setItem(chave, JSON.stringify({ lista, porEnviar, base }))
    } catch (e) {
      console.error('Não foi possível guardar a lista neste computador', e)
    }
  }

  function avisar() {
    versao += 1
    ouvintes.forEach((f) => f())
  }

  async function enviar() {
    if (aEnviar || !porEnviar) return
    aEnviar = true
    avisar()
    let voltarATentar = false
    try {
      for (let tentativa = 0; tentativa < 4; tentativa += 1) {
        const aMandar = lista
        const remota = validarLista(await remote.ler())
        const juntada = remota ? juntarListas(base, aMandar, remota) : aMandar
        try {
          await remote.gravar(juntada)
        } catch (e) {
          if (e instanceof ConflitoGravacao) continue
          throw e
        }
        base = juntada
        if (lista === aMandar) {
          lista = juntada
          porEnviar = false
        } else {
          // alterado enquanto gravava: fica por enviar
          lista = juntarListas(aMandar, lista, juntada)
          voltarATentar = true
        }
        guardarLocal()
        break
      }
    } catch {
      // fica por enviar: tenta de novo ao carregar a lista ou ao voltar à rede
    } finally {
      aEnviar = false
      avisar()
      if (voltarATentar) void enviar()
    }
  }

  return {
    obter: () => lista,
    alterar(f) {
      const nova = f(lista)
      if (nova === lista) return
      lista = { ...nova, updatedAt: agora() }
      porEnviar = true
      guardarLocal()
      avisar()
      void enviar()
    },
    esquecerBase() {
      base = LISTA_VAZIA
      porEnviar = true
      guardarLocal()
    },
    async carregar() {
      try {
        if (aEnviar) return
        const remota = validarLista(await remote.ler())
        // uma gravação pode ter começado durante a leitura: ela já junta tudo
        if (aEnviar) return
        if (remota) {
          const juntada = juntarListas(base, lista, remota)
          lista = mesmaLista(juntada, lista) ? lista : juntada
          base = remota
          porEnviar = !mesmaLista(juntada, remota)
          guardarLocal()
        } else if (lista.updatedAt > 0) {
          porEnviar = true
        }
      } catch {
        // sem rede: continua com a cópia local
      }
      avisar()
      await enviar()
    },
    estado: () => (aEnviar ? 'aGuardar' : porEnviar ? 'porEnviar' : 'guardada'),
    versao: () => versao,
    subscrever(f) {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
  }
}
