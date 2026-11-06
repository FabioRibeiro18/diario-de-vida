import { definirQuantidade, marcarDespensa, normalizar, type ItemDespensa, type Lista, type Novo } from '../compras/lista'

// Sem modelo: quantidades e nomes têm de ser exatos, e isto altera a despensa.
const GASTEI = /^(?:ja\s+)?(gastei|usei|consumi|acabei|acabou|acabaram)\b/

const PALAVRAS_NUMERO: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 }

function produtoPedido(texto: string, despensa: ItemDespensa[]): { unico?: ItemDespensa; varios: ItemDespensa[] } {
  const inteiros = despensa.filter((x) => texto.includes(normalizar(x.name)))
  if (inteiros.length === 1) return { unico: inteiros[0], varios: [] }
  if (inteiros.length > 1) return { varios: inteiros }
  const palavras = new Set(texto.split(/[^a-z0-9]+/))
  const parciais = despensa.filter((x) => normalizar(x.name).split(/[^a-z0-9]+/).some((p) => p.length >= 3 && palavras.has(p)))
  return parciais.length === 1 ? { unico: parciais[0], varios: [] } : { varios: parciais }
}

// null: não é sobre a despensa (por exemplo, "gastei 20 euros no jantar") e segue para a conversa normal
export function registarGasto(lista: Lista, pedido: string, chave: string, novo: () => Novo): { lista: Lista; resposta: string; alterou: boolean } | null {
  const texto = normalizar(pedido).replace(/\s+/g, ' ').trim()
  const verbo = GASTEI.exec(texto)?.[1]
  if (!verbo || /\b(euros?|eur)\b|€/.test(texto)) return null
  const { unico, varios } = produtoPedido(texto, lista.despensa ?? [])
  if (varios.length > 1) return { lista, alterou: false, resposta: `Não sei a qual te referes: ${varios.map((x) => x.name).join(', ')}. A despensa não foi alterada.` }
  if (!unico) return null

  if (verbo === 'acabou' || verbo === 'acabaram' || verbo === 'acabei') {
    const alterada = marcarDespensa(lista, unico.id, false, chave, novo())
    return { lista: alterada, alterou: true, resposta: `${unico.name} acabou e foi para a lista de compras.` }
  }
  if (unico.qtd === undefined) {
    return { lista, alterou: false, resposta: `${unico.name} não tem quantidade na despensa. Diz "acabou ${unico.name}" quando acabar, ou indica a quantidade em Casa → Despensa.` }
  }
  const numero = /\b(\d+)\b/.exec(texto)?.[1]
  const escrito = texto.split(' ').find((p) => PALAVRAS_NUMERO[p])
  const gasto = numero ? Number(numero) : escrito ? PALAVRAS_NUMERO[escrito] : 1
  const r = definirQuantidade(lista, unico.id, unico.qtd - gasto, chave, novo())
  const ficou = Math.max(0, unico.qtd - gasto)
  return { lista: r.lista, alterou: true, resposta: `Registei: ficam ${ficou} de ${unico.name}.${r.foiParaLista ? ' Chegou ao mínimo e foi para a lista de compras.' : ''}` }
}
