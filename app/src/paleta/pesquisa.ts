import { formatarEuros, mesDe, normalizar, type Lista } from '../compras/lista'
import type { Evento } from '../calendario/calendario'
import type { DiaDatado } from '../dados/pesoSono'
import { MOMENTOS, itensDe, lerRefeicoes, nomeDe } from '../dados/refeicoes'
import { formatarData } from '../dados/resumoDia'
import type { Movimento } from '../financas/movimentos'

export type Destino = { pagina: string; data?: string; texto?: string; parte?: string }
export type ItemPaleta = { id: string; titulo: string; detalhe?: string; grupo: string; destino: Destino }

type Fontes = {
  dias?: DiaDatado[]
  lista?: Lista | null
  mes?: string
  eventos?: Evento[]
  movimentos?: Movimento[]
}

export function recolherItens({ dias = [], lista, mes = '', eventos = [], movimentos = [] }: Fontes): ItemPaleta[] {
  const itens: ItemPaleta[] = []
  const recentes = [...dias].sort((a, b) => b.data.localeCompare(a.data))
  for (const { data, dados } of recentes) {
    for (const m of MOMENTOS) {
      itensDe(lerRefeicoes(dados), m.id).forEach((item, i) => {
        const nome = nomeDe(item)
        if (nome) itens.push({ id: `ref-${data}-${m.id}-${i}`, titulo: nome, detalhe: `${m.nome} · ${formatarData(data)}`, grupo: 'Refeições', destino: { pagina: 'dia', data } })
      })
    }
  }
  if (lista) {
    const vistos = new Set<string>()
    const juntar = (nome: string, detalhe: string) => {
      const k = normalizar(nome)
      if (!k || vistos.has(k)) return
      vistos.add(k)
      itens.push({ id: `casa-${k}`, titulo: nome, detalhe, grupo: 'Casa', destino: { pagina: 'compras' } })
    }
    for (const x of mesDe(lista, mes).items) juntar(x.name, x.done ? 'Comprado este mês' : 'Por comprar')
    for (const x of lista.despensa ?? []) juntar(x.name, 'Despensa')
    for (const x of lista.produtos ?? []) juntar(x.name, 'Produto conhecido')
  }
  for (const e of eventos) {
    itens.push({ id: `ev-${e.tipo}-${e.id ?? ''}-${e.data}-${e.inicio}`, titulo: e.titulo, detalhe: `${formatarData(e.data)} às ${e.inicio}`, grupo: 'Calendário', destino: { pagina: 'calendario' } })
  }
  for (const m of [...movimentos].sort((a, b) => b.data.localeCompare(a.data))) {
    itens.push({ id: `mov-${m.id}`, titulo: m.comerciante, detalhe: `${formatarData(m.data)} · ${formatarEuros(Math.abs(m.centimos))}${m.categoria ? ` · ${m.categoria}` : ''}`, grupo: 'Finanças', destino: { pagina: 'financas', texto: m.comerciante } })
  }
  return itens
}

function pontuacao(titulo: string, termo: string): number {
  if (titulo.startsWith(termo)) return 0
  return titulo.split(/\s+/).some((p) => p.startsWith(termo)) ? 1 : 2
}

// Todas as palavras têm de aparecer. Sem acentos nem maiúsculas: «acucar» encontra «Açúcar».
export function pesquisar(termo: string, itens: ItemPaleta[], limite = 12): ItemPaleta[] {
  const t = normalizar(termo).trim()
  if (!t) return []
  const palavras = t.split(/\s+/)
  return itens
    .map((item, ordem) => ({ item, ordem, titulo: normalizar(item.titulo), tudo: normalizar(`${item.titulo} ${item.detalhe ?? ''} ${item.grupo}`) }))
    .filter((x) => palavras.every((p) => x.tudo.includes(p)))
    .map((x) => ({ ...x, nota: pontuacao(x.titulo, t) }))
    .sort((a, b) => a.nota - b.nota || a.ordem - b.ordem)
    .slice(0, limite)
    .map((x) => x.item)
}
