import { somarDias } from '../dados/resumoDia'
import { estaNaLista, importarLinhas, normalizar, type Lista, type Novo, type Receita, type RefeicaoEmenta } from './lista'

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

function haEmCasa(lista: Lista, nome: string): boolean {
  return (lista.despensa ?? []).some((x) => raiz(x.name) === raiz(nome) && x.tem !== false && (x.qtd === undefined || x.qtd > 0))
}

// O que as refeições destes dias pedem e não está em casa nem já na lista.
// Uma refeição escrita sem receita não tem ingredientes conhecidos, por isso não acrescenta nada.
export function emFalta(lista: Lista, mes: string, datas: string[], conhecidas: Pick<Receita, 'nome' | 'ingredientes'>[] = lista.receitas ?? []): string[] {
  const receitas = new Map(conhecidas.map((r) => [chave(r.nome), r]))
  const fora = new Map<string, string>()
  for (const r of lista.ementa ?? []) {
    if (!datas.includes(r.data)) continue
    for (const i of receitas.get(chave(r.texto))?.ingredientes ?? []) {
      const k = raiz(i)
      if (!fora.has(k) && !haEmCasa(lista, i) && !estaNaLista(lista, mes, i)) fora.set(k, i)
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
