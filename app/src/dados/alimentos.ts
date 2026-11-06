// Pesquisa na Open Food Facts, uma base de dados aberta. Só sai o nome do alimento.

export type Alimento = { nome: string; marca: string; kcal100: number }

const MAX = 8

export async function pesquisarAlimentos(termo: string, lerPagina: (url: string) => Promise<string>): Promise<Alimento[]> {
  const limpo = termo.trim().slice(0, 80)
  if (!limpo) return []
  const params = new URLSearchParams({ search_terms: limpo, search_simple: '1', action: 'process', json: '1', page_size: '20', fields: 'product_name,brands,nutriments' })
  const r = JSON.parse(await lerPagina(`https://world.openfoodfacts.org/cgi/search.pl?${params}`)) as { products?: Record<string, unknown>[] }
  const vistos = new Set<string>()
  const alimentos: Alimento[] = []
  for (const p of Array.isArray(r?.products) ? r.products : []) {
    const nome = typeof p?.product_name === 'string' ? p.product_name.trim() : ''
    const kcal = Number((p?.nutriments as Record<string, unknown> | undefined)?.['energy-kcal_100g'])
    // valores acima de 900 kcal por 100 g não são possíveis: são erros da base de dados
    if (!nome || !Number.isFinite(kcal) || kcal <= 0 || kcal > 900) continue
    const marca = typeof p.brands === 'string' ? p.brands.split(',')[0].trim() : ''
    const chave = `${nome}|${marca}`.toLowerCase()
    if (vistos.has(chave)) continue
    vistos.add(chave)
    alimentos.push({ nome, marca, kcal100: Math.round(kcal) })
    if (alimentos.length === MAX) break
  }
  return alimentos
}

export function kcalPara(kcal100: number, gramas: number): number {
  return Math.round((kcal100 * gramas) / 100)
}
