import { somarDias } from '../dados/resumoDia'
import { estaNaLista, importarLinhas, normalizar, type Lista, type Novo, type QuemNaoGosta, type Receita, type RefeicaoEmenta } from './lista'

export const MOMENTOS_EMENTA = [
  { id: 'almoco', nome: 'Almoço' },
  { id: 'jantar', nome: 'Jantar' },
] as const

// Como no plano de treino, a semana vai de domingo a sábado.
export function semanaDe(data: string): string[] {
  const [a, m, d] = data.split('-').map(Number)
  const domingo = somarDias(data, -new Date(a, m - 1, d).getDay())
  return Array.from({ length: 7 }, (_, i) => somarDias(domingo, i))
}

const chave = (s: string) => normalizar(s).trim().replace(/\s+/g, ' ')
// «cebolas» e «cebola» são o mesmo produto
const raiz = (s: string) => chave(s).replace(/s\b/g, '')

export function lerIngredientes(texto: string): string[] {
  const vistos = new Set<string>()
  return texto.split(/[\n,;]+/).map((s) => s.trim()).filter((s) => {
    const k = raiz(s)
    if (!k || vistos.has(k)) return false
    vistos.add(k)
    return true
  })
}

export function definirRefeicao(lista: Lista, data: string, momento: RefeicaoEmenta['momento'], texto: string): Lista {
  const id = `${data}|${momento}`
  const limpo = texto.trim()
  const atual = lista.ementa ?? []
  if ((atual.find((r) => r.id === id)?.texto ?? '') === limpo) return lista
  const resto = atual.filter((r) => r.id !== id)
  return { ...lista, ementa: limpo ? [...resto, { id, data, momento, texto: limpo }] : resto }
}

export function guardarReceita(lista: Lista, nome: string, ingredientes: string, id: string): { lista: Lista } | { erro: string } {
  const limpo = nome.trim()
  const lidos = lerIngredientes(ingredientes)
  if (!limpo) return { erro: 'Escreve o nome da receita.' }
  if (!lidos.length) return { erro: 'Escreve pelo menos um ingrediente.' }
  const atual = lista.receitas ?? []
  const existente = atual.find((r) => chave(r.nome) === chave(limpo))
  const receita: Receita = { id: existente?.id ?? id, nome: limpo, ingredientes: lidos }
  return { lista: { ...lista, receitas: existente ? atual.map((r) => (r === existente ? receita : r)) : [...atual, receita] } }
}

export function removerReceita(lista: Lista, id: string): Lista {
  return { ...lista, receitas: (lista.receitas ?? []).filter((r) => r.id !== id) }
}

// --- Ingredientes de que a casa não gosta ---

export function nomesEvitar(lista: Lista | null | undefined): string[] {
  return (lista?.evitar ?? []).map((x) => x.nome)
}

/** Aceita vários de uma vez, separados por vírgulas ou linhas; ignora os que já lá estão. */
export function adicionarEvitar(lista: Lista, texto: string, quem?: QuemNaoGosta): Lista {
  const atual = lista.evitar ?? []
  const vistos = new Set(atual.map((x) => raiz(x.nome)))
  const novos = lerIngredientes(texto).filter((n) => !vistos.has(raiz(n)))
  return novos.length ? { ...lista, evitar: [...atual, ...novos.map((nome) => (quem ? { nome, quem } : { nome }))] } : lista
}

/** Muda quem não gosta; sem `quem`, passam a ser os dois. */
export function definirQuemEvitar(lista: Lista, nome: string, quem?: QuemNaoGosta): Lista {
  return { ...lista, evitar: (lista.evitar ?? []).map((x) => (raiz(x.nome) === raiz(nome) ? (quem ? { nome: x.nome, quem } : { nome: x.nome }) : x)) }
}

export function removerEvitar(lista: Lista, nome: string): Lista {
  return { ...lista, evitar: (lista.evitar ?? []).filter((x) => raiz(x.nome) !== raiz(nome)) }
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Os evitados que aparecem nestes ingredientes, como palavra inteira: «coentros» apanha «1 molho de coentros frescos», «cebola» não apanha «cebolinho». */
export function evitadosEm(ingredientes: string[], evitar: string[]): string[] {
  const textos = ingredientes.map(raiz)
  return evitar.filter((e) => {
    const k = raiz(e)
    if (!k) return false
    const re = new RegExp(`(^|[^a-z0-9])${escapar(k)}($|[^a-z0-9])`)
    return textos.some((t) => re.test(t))
  })
}

/** Linha para o contexto da IA: sem nada na lista, não acrescenta nada. */
export function avisoEvitarParaIa(nomes: string[]): string {
  return nomes.length ? `
Ingredientes de que a casa não gosta (nunca os sugiras em refeições, receitas ou compras, nem como alternativa): ${nomes.join(', ')}.` : ''
}

function haEmCasa(lista: Lista, nome: string): boolean {
  return (lista.despensa ?? []).some((x) => raiz(x.name) === raiz(nome) && x.tem !== false && (x.qtd === undefined || x.qtd > 0))
}

// O que as refeições destes dias pedem e não está em casa nem já na lista.
// Uma refeição escrita sem receita não tem ingredientes conhecidos, por isso não acrescenta nada.
export function emFalta(lista: Lista, mes: string, datas: string[], conhecidas: Pick<Receita, 'nome' | 'ingredientes'>[] = lista.receitas ?? []): string[] {
  const receitas = new Map(conhecidas.map((r) => [chave(r.nome), r]))
  const evitar = nomesEvitar(lista)
  const fora = new Map<string, string>()
  for (const r of lista.ementa ?? []) {
    if (!datas.includes(r.data)) continue
    for (const i of receitas.get(chave(r.texto))?.ingredientes ?? []) {
      const k = raiz(i)
      if (!fora.has(k) && !evitadosEm([i], evitar).length && !haEmCasa(lista, i) && !estaNaLista(lista, mes, i)) fora.set(k, i)
    }
  }
  return [...fora.values()]
}

export function porNaListaDeCompras(lista: Lista, mes: string, nomes: string[], novo: () => Novo): Lista {
  return importarLinhas(lista, mes, nomes.map((nome) => ({ nome, qty: '', loja: '', cat: 'auto' })), novo).lista
}

// A ementa só tem almoço e jantar; no registo do dia chamam-se lunch e dinner.
const MOMENTO_DO_DIA = { almoco: 'lunch', jantar: 'dinner' } as const
export type PratoDoDia = { momento: (typeof MOMENTO_DO_DIA)[keyof typeof MOMENTO_DO_DIA]; texto: string }

export function ementaDoDia(lista: Lista | null | undefined, data: string): PratoDoDia[] {
  return MOMENTOS_EMENTA.flatMap((m) => {
    const texto = lista?.ementa?.find((r) => r.id === `${data}|${m.id}`)?.texto.trim()
    return texto ? [{ momento: MOMENTO_DO_DIA[m.id], texto }] : []
  })
}
