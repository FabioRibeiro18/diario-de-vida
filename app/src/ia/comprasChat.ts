import { normalizar } from '../compras/lista'
import { extrairJson, type PedirIa } from './ia'

export type PedidoCompra = { nome: string; qty: string; loja: string }

const VERBO = /\b(adiciona|adicione|acrescenta|acrescente|junta|junte|poe|ponha|mete|coloca|coloque|inclui|inclua)\b/
const DESTINO = /\b(lista|compras)\b/

export function pedeParaAdicionar(texto: string): boolean {
  const k = normalizar(texto)
  return VERBO.test(k) && DESTINO.test(k)
}

const PROMPT =
  'Extrais produtos de um pedido para uma lista de compras. Responde APENAS em JSON sem markdown: {"itens":[{"nome":"","qty":"","loja":""}]}. "qty" e "loja" ficam vazios se o pedido nao os indicar. Usa so palavras do pedido.'

// O modelo só organiza o pedido: um produto cujo nome não esteja no texto é descartado.
export async function lerPedidoCompra(texto: string, pedir: PedirIa): Promise<PedidoCompra[]> {
  const resposta = await pedir({ systemPrompt: PROMPT, userPrompt: texto, maxTokens: 400, purpose: 'compras' })
  const r = extrairJson(resposta) as { itens?: { nome?: unknown; qty?: unknown; loja?: unknown }[] }
  const pedido = normalizar(texto)
  const itens: PedidoCompra[] = []
  for (const i of Array.isArray(r?.itens) ? r.itens.slice(0, 20) : []) {
    const nome = typeof i?.nome === 'string' ? i.nome.replace(/\s+/g, ' ').trim() : ''
    if (!nome || !pedido.includes(normalizar(nome))) continue
    const loja = typeof i.loja === 'string' && pedido.includes(normalizar(i.loja)) ? i.loja.trim() : ''
    // o modelo tende a inventar "1": a quantidade também tem de estar no pedido
    const qtyLida = typeof i.qty === 'string' || typeof i.qty === 'number' ? String(i.qty).trim().slice(0, 14) : ''
    const qty = qtyLida && pedido.includes(normalizar(qtyLida)) ? qtyLida : ''
    itens.push({ nome, qty, loja })
  }
  return itens
}

export function descreverAdicionados(itens: PedidoCompra[]): string {
  return itens.map((i) => `${i.nome}${i.qty ? ` (${i.qty})` : ''}${i.loja ? ` · ${i.loja}` : ''}`).join(', ')
}
