// Cenário médio = a média histórica; os outros dois ficam 3 pontos abaixo e acima
export function retornosDaMedia(media: number): number[] {
  const m = Math.round(media * 10) / 10
  return [Math.round((m - 3) * 10) / 10, m, Math.round((m + 3) * 10) / 10]
}
