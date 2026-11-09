// Lê um valor escrito à portuguesa (1.234,56 €, 1234.5, 1 000) e devolve o número, ou null.
export function lerNumero(s: string): number | null {
  const limpo = s.replace(/\s|€/g, '')
  const semMilhares = limpo.includes(',') ? limpo.replace(/\./g, '') : /^\d{1,3}(\.\d{3})+$/.test(limpo) ? limpo.replace(/\./g, '') : limpo
  const n = Number(semMilhares.replace(',', '.'))
  return s.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null
}
