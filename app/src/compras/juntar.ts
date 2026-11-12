import { juntarApagao } from './apagao'
import { normalizar, type ItemDespensa, type ItemLista, type Lista, type Loja, type Mes } from './lista'

// Junta o que dois computadores alteraram desde a última vez que ficaram iguais (`base`).
// Campo a campo: o que só um mudou fica; se os dois mudaram o mesmo, ganha o deste computador.

// A mesma informação pode vir com os campos por outra ordem depois de lida da nuvem
const ordenado = (_k: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1)))
  : v)
export const igual = (a: unknown, b: unknown) => JSON.stringify(a, ordenado) === JSON.stringify(b, ordenado)

export function juntarCampos<T extends object>(base: T | undefined, local: T, remota: T): T {
  const fora = { ...remota } as Record<string, unknown>
  const b = (base ?? {}) as Record<string, unknown>
  const l = local as Record<string, unknown>
  for (const k of new Set([...Object.keys(l), ...Object.keys(b)])) {
    if (igual(l[k], b[k])) continue
    if (l[k] === undefined) delete fora[k]
    else fora[k] = l[k]
  }
  return fora as T
}

export function juntarPorChave<T extends object>(base: T[], local: T[], remota: T[], chave: (x: T) => string, campos: (b: T | undefined, l: T, r: T) => T = juntarCampos): T[] {
  const mapa = (lista: T[]) => new Map(lista.map((x) => [chave(x), x]))
  const b = mapa(base)
  const l = mapa(local)
  const r = mapa(remota)
  const fora: T[] = []
  for (const k of new Set([...r.keys(), ...l.keys()])) {
    const nl = l.get(k)
    const nr = r.get(k)
    const nb = b.get(k)
    if (nl && nr) fora.push(campos(nb, nl, nr))
    // apagado de um lado: só volta se o outro lado o tiver alterado entretanto
    else if (nl && (!nb || !igual(nl, nb))) fora.push(nl)
    else if (nr && (!nb || !igual(nr, nb))) fora.push(nr)
  }
  return fora
}

// Os dois gastaram: somam-se as duas diferenças, em vez de uma apagar a outra
function juntarDespensa(b: ItemDespensa | undefined, l: ItemDespensa, r: ItemDespensa): ItemDespensa {
  const junto = juntarCampos(b, l, r)
  if (b?.qtd === undefined || l.qtd === undefined || r.qtd === undefined) return junto
  const qtd = Math.max(0, b.qtd + (l.qtd - b.qtd) + (r.qtd - b.qtd))
  return { ...junto, qtd, tem: qtd > 0 }
}

function semRepetidosPorComprar(itens: ItemLista[]): ItemLista[] {
  const vistos = new Set<string>()
  return itens.filter((x) => {
    if (x.done) return true
    const k = normalizar(x.name)
    if (vistos.has(k)) return false
    vistos.add(k)
    return true
  })
}

// Se os dois criaram a mesma loja, uma fica escondida, mas as compras feitas nela mantêm o nome
function semLojasRepetidas(lojas: Loja[]): Loja[] {
  const vistas = new Set<string>()
  return lojas.map((l) => {
    if (l.removida) return l
    const k = normalizar(l.nome)
    if (vistas.has(k)) return { ...l, removida: true }
    vistas.add(k)
    return l
  })
}

export function juntarListas(base: Lista, local: Lista, remota: Lista): Lista {
  const months: Record<string, Mes> = {}
  for (const chave of new Set([...Object.keys(local.months), ...Object.keys(remota.months)])) {
    const b = base.months[chave]
    const l = local.months[chave]
    const r = remota.months[chave]
    const items = semRepetidosPorComprar(juntarPorChave(b?.items ?? [], l?.items ?? [], r?.items ?? [], (x) => x.id))
    const buys = juntarPorChave(b?.buys ?? [], l?.buys ?? [], r?.buys ?? [], (x) => x.id)
    if (items.length || buys.length) months[chave] = { items, buys }
  }
  const nome = (x: { name: string }) => normalizar(x.name)
  const produtos = juntarPorChave(base.produtos ?? [], local.produtos ?? [], remota.produtos ?? [], nome)
  const despensa = juntarPorChave(base.despensa ?? [], local.despensa ?? [], remota.despensa ?? [], nome, juntarDespensa)
  const lojas = semLojasRepetidas(juntarPorChave(base.lojas ?? [], local.lojas ?? [], remota.lojas ?? [], (x) => x.id))
  const porId = (x: { id: string }) => x.id
  const receitas = juntarPorChave(base.receitas ?? [], local.receitas ?? [], remota.receitas ?? [], porId)
  const ementa = juntarPorChave(base.ementa ?? [], local.ementa ?? [], remota.ementa ?? [], porId)
  const evitar = juntarPorChave(base.evitar ?? [], local.evitar ?? [], remota.evitar ?? [], (x) => normalizar(x.nome).replace(/s\b/g, ''))
  const apagao = juntarApagao(base.apagao, local.apagao, remota.apagao)
  const prendas = juntarPorChave(base.prendas ?? [], local.prendas ?? [], remota.prendas ?? [], porId)
  const prendasOrcamento = juntarCampos(base.prendasOrcamento, local.prendasOrcamento ?? {}, remota.prendasOrcamento ?? {})
  return {
    months,
    updatedAt: Math.max(local.updatedAt, remota.updatedAt),
    ...(local.receitas || remota.receitas ? { receitas } : {}),
    ...(local.ementa || remota.ementa ? { ementa } : {}),
    ...(local.produtos || remota.produtos ? { produtos } : {}),
    ...(local.despensa || remota.despensa ? { despensa } : {}),
    ...(local.lojas || remota.lojas ? { lojas } : {}),
    ...(local.evitar || remota.evitar ? { evitar } : {}),
    ...(apagao ? { apagao } : {}),
    ...(local.prendas || remota.prendas ? { prendas } : {}),
    ...(local.prendasOrcamento || remota.prendasOrcamento ? { prendasOrcamento } : {}),
  }
}

export function mesmaLista(a: Lista, b: Lista): boolean {
  return igual({ ...a, updatedAt: 0 }, { ...b, updatedAt: 0 })
}
