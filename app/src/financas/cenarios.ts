// Cenário médio = a média histórica; os outros dois ficam 3 pontos abaixo e acima
export function retornosDaMedia(media: number): number[] {
  const m = Math.round(media * 10) / 10
  return [Math.round((m - 3) * 10) / 10, m, Math.round((m + 3) * 10) / 10]
}

// Expetativas realistas: o histórico de poucas ações vencedoras exagera o futuro.
// A longo prazo, um índice mundial de ações rendeu ~7% ao ano antes de custos;
// tirando comissões e câmbio, fica ~6%. Baixo 2% (década fraca), alto 9%.
// Se a média da carteira for ainda mais baixa, fica a média.
export const RETORNOS_REALISTAS = [2, 6, 9]
export function retornosRealistas(media?: number | null): number[] {
  if (media == null || !Number.isFinite(media) || media >= RETORNOS_REALISTAS[1]) return [...RETORNOS_REALISTAS]
  const m = Math.round(media * 10) / 10
  return [Math.round((m - 4) * 10) / 10, m, Math.round((m + 3) * 10) / 10]
}
