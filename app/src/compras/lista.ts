export const LOJAS = [
  { id: 'normal', nome: 'Normal' },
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

export type ItemLista = { id: string; name: string; qty: string; cat: string; done: boolean; at: number; doneAt: number }
export type Compra = { id: string; date: string; amount: number; store: string; note: string; at: number }
export type Mes = { items: ItemLista[]; buys: Compra[] }
export type Lista = { months: Record<string, Mes>; updatedAt: number }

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

export function adicionarItem(lista: Lista, chave: string, nome: string, qty: string, cat: string, novo: Novo): { lista: Lista; repetido: string | null } {
  const limpo = nome.replace(/\s+/g, ' ').trim().slice(0, 60)
  if (!limpo) return { lista, repetido: null }
  const quantidade = qty.replace(/\s+/g, ' ').trim().slice(0, 14)
  const mes = mesDe(lista, chave)
  const existente = mes.items.find((x) => !x.done && normalizar(x.name) === normalizar(limpo))
  if (existente) {
    const items = mes.items.map((x) => (x === existente && quantidade && !x.qty ? { ...x, qty: quantidade } : x))
    return { lista: comMes(lista, chave, { ...mes, items }), repetido: existente.name }
  }
  const categoria = CATEGORIAS.some((c) => c.id === cat) ? cat : adivinharCategoria(limpo)
  const item: ItemLista = { id: novo.id, name: limpo, qty: quantidade, cat: categoria, done: false, at: novo.agora, doneAt: 0 }
  return { lista: comMes(lista, chave, { ...mes, items: [...mes.items, item] }), repetido: null }
}

export function alternarItem(lista: Lista, chave: string, id: string, agora: number): Lista {
  const mes = mesDe(lista, chave)
  return comMes(lista, chave, {
    ...mes,
    items: mes.items.map((x) => (x.id === id ? { ...x, done: !x.done, doneAt: x.done ? 0 : agora } : x)),
  })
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
    linhas.push(c.nome, ...itens.map((x) => `• ${x.name}${x.qty ? ` (${x.qty})` : ''}`), '')
  }
  return linhas.join('\n').trim()
}

// Só aceita o que tem a forma esperada: os dados vêm da nuvem ou de uma cópia local.
export function validarLista(v: unknown): Lista | null {
  if (!v || typeof v !== 'object') return null
  const { months, updatedAt } = v as Partial<Lista>
  if (!months || typeof months !== 'object') return null
  const limpos: Record<string, Mes> = {}
  for (const [k, m] of Object.entries(months)) {
    if (!/^\d{4}-\d{2}$/.test(k) || !m || typeof m !== 'object') continue
    limpos[k] = {
      items: Array.isArray(m.items) ? m.items.filter((x) => x && typeof x.name === 'string' && typeof x.id === 'string') : [],
      buys: Array.isArray(m.buys) ? m.buys.filter((b) => b && typeof b.id === 'string' && Number(b.amount) > 0) : [],
    }
  }
  return { months: limpos, updatedAt: Number(updatedAt) || 0 }
}

// ── Guardar na conta ──

export type RemoteLista = {
  ler(): Promise<unknown>
  gravar(lista: Lista): Promise<void>
}

export type EstadoLista = 'guardada' | 'aGuardar' | 'porEnviar'

type Armazem = { getItem(k: string): string | null; setItem(k: string, v: string): void }

export type ListaStore = {
  obter(): Lista
  alterar(f: (l: Lista) => Lista): void
  carregar(): Promise<void>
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
  const ouvintes = new Set<() => void>()

  try {
    const guardado = JSON.parse(storage.getItem(chave) ?? 'null') as { lista?: unknown; porEnviar?: unknown } | null
    lista = validarLista(guardado?.lista) ?? LISTA_VAZIA
    porEnviar = guardado?.porEnviar === true
  } catch {
    // cópia local corrompida: a nuvem repõe a lista
  }

  function guardarLocal() {
    try {
      storage.setItem(chave, JSON.stringify({ lista, porEnviar }))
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
    const aMandar = lista
    try {
      await remote.gravar(aMandar)
      if (lista === aMandar) porEnviar = false
      guardarLocal()
    } catch {
      // fica por enviar: tenta de novo ao carregar a lista ou ao voltar à rede
    } finally {
      aEnviar = false
      avisar()
      if (porEnviar && lista !== aMandar) void enviar()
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
    async carregar() {
      try {
        const remota = validarLista(await remote.ler())
        if (remota && remota.updatedAt > lista.updatedAt) {
          lista = remota
          porEnviar = false
          guardarLocal()
        } else if (lista.updatedAt > (remota?.updatedAt ?? 0)) {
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
