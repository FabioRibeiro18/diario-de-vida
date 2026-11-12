import { extrairJson, type PedirIa } from '../ia/ia'
import { lerProduto, type PrecoLido } from './precos'

// Procurar preços com o Claude Code deste computador: o Claude só encontra os links,
// o preço lê-o a app na página da loja (como nos links escritos à mão).

export type ClaudeLocal = {
  disponivel: () => Promise<boolean>
  procurarLinks: (produtos: string[]) => Promise<string>
}

export const LOJAS_ONLINE: { dominio: string; nome: string }[] = [
  { dominio: 'continente.pt', nome: 'Continente' },
  { dominio: 'pingodoce.pt', nome: 'Pingo Doce' },
  { dominio: 'auchan.pt', nome: 'Auchan' },
  { dominio: 'intermarche.pt', nome: 'Intermarché' },
  { dominio: 'minipreco.pt', nome: 'Minipreço' },
  { dominio: 'elcorteingles.pt', nome: 'El Corte Inglés' },
]

export const MAX_PRODUTOS_CLAUDE = 30

export function lojaOnline(link: string): string | null {
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.port) return null
  const host = url.hostname.toLowerCase()
  return LOJAS_ONLINE.find((l) => host === l.dominio || host.endsWith(`.${l.dominio}`))?.nome ?? null
}

export type LinkEncontrado = { nome: string; loja: string; link: string }

// Só links das lojas da lista, um por loja e produto, e só para produtos pedidos
export function linksDoClaude(texto: string, nomes: string[]): LinkEncontrado[] {
  const r = extrairJson(texto) as { links?: { i?: unknown; link?: unknown }[] }
  const vistos = new Set<string>()
  const saida: LinkEncontrado[] = []
  for (const x of Array.isArray(r?.links) ? r.links : []) {
    const nome = nomes[Number(x?.i)]
    const link = typeof x?.link === 'string' ? x.link.trim() : ''
    const loja = lojaOnline(link)
    if (!nome || !loja || vistos.has(`${nome}|${loja}`)) continue
    vistos.add(`${nome}|${loja}`)
    saida.push({ nome, loja, link })
  }
  return saida
}

// ── Ligado por conta, neste computador; uma procura por dia ──

type KeyValue = { getItem(k: string): string | null; setItem(k: string, v: string): void }

const chaveLigado = (uid: string) => `dv2:${uid}:claude-ligado`
const chaveUltima = (uid: string) => `dv2:${uid}:claude-ultima-procura`

export function lerClaudeLigado(s: KeyValue, uid: string): boolean {
  try {
    return s.getItem(chaveLigado(uid)) === '1'
  } catch {
    return false
  }
}

export function guardarClaudeLigado(s: KeyValue, uid: string, ligado: boolean): void {
  try {
    s.setItem(chaveLigado(uid), ligado ? '1' : '0')
  } catch {
    // sem armazenamento, vale até fechar a app
  }
}

export function jaProcurouHoje(s: KeyValue, uid: string, hoje: string): boolean {
  try {
    return s.getItem(chaveUltima(uid)) === hoje
  } catch {
    return false
  }
}

export function marcarProcura(s: KeyValue, uid: string, hoje: string): void {
  try {
    s.setItem(chaveUltima(uid), hoje)
  } catch {
    // sem armazenamento não há limite guardado
  }
}

// ── Procurar ──

export type ResultadoProcura = { produtos: number; precos: number; semPreco: string[] }

// Por produto, grava do mais caro para o mais barato: o preço atual fica o mais barato e
// a comparação por loja fica com todos. `aoLer` recebe o link do mais barato.
export async function procurarPrecos(
  nomes: string[],
  claude: ClaudeLocal,
  lerPagina: (url: string) => Promise<string>,
  pedir: PedirIa,
  mes: string,
  hoje: string,
  aoLer: (nome: string, preco: PrecoLido, link: string) => void,
): Promise<ResultadoProcura> {
  const lote = nomes.slice(0, MAX_PRODUTOS_CLAUDE)
  const links = linksDoClaude(await claude.procurarLinks(lote), lote)
  let precos = 0
  const comPreco = new Set<string>()
  for (const nome of lote) {
    const lidos: { preco: PrecoLido; link: string }[] = []
    for (const l of links.filter((x) => x.nome === nome)) {
      try {
        const preco = await lerProduto({ nome, link: l.link }, mes, hoje, lerPagina, pedir)
        if (preco && preco.centimos !== null) lidos.push({ preco: { ...preco, loja: l.loja }, link: l.link })
      } catch {
        // página que não abriu: fica de fora
      }
    }
    lidos.sort((a, b) => (b.preco.centimos ?? 0) - (a.preco.centimos ?? 0))
    for (const x of lidos) aoLer(nome, x.preco, x.link)
    precos += lidos.length
    if (lidos.length) comPreco.add(nome)
  }
  return { produtos: comPreco.size, precos, semPreco: lote.filter((n) => !comPreco.has(n)) }
}
