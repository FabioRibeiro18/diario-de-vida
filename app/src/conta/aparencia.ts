import type { KeyValue } from '../dados/dayStore'

export const TAMANHOS = [
  { id: 'normal', nome: 'Normal', zoom: 1 },
  { id: 'grande', nome: 'Grande', zoom: 1.12 },
  { id: 'maior', nome: 'Maior', zoom: 1.25 },
] as const

export type Tamanho = (typeof TAMANHOS)[number]['id']

const CHAVE_TAMANHO = 'dv2:tamanho-texto'
const CHAVE_PAGINA = 'dv2:ultima-pagina'

export function lerTamanho(s: KeyValue): Tamanho {
  const v = s.getItem(CHAVE_TAMANHO)
  return TAMANHOS.find((t) => t.id === v)?.id ?? 'normal'
}

// Os tamanhos do CSS estão em píxeis, por isso muda-se a escala de toda a página.
export function aplicarTamanho(t: Tamanho, raiz: { style: { setProperty(k: string, v: string): void } }): void {
  raiz.style.setProperty('zoom', String(TAMANHOS.find((x) => x.id === t)?.zoom ?? 1))
}

export function guardarTamanho(s: KeyValue, t: Tamanho): void {
  s.setItem(CHAVE_TAMANHO, t)
}

export function lerUltimaPagina<T extends string>(s: KeyValue, validas: readonly T[], reserva: T): T {
  const v = s.getItem(CHAVE_PAGINA)
  return validas.find((p) => p === v) ?? reserva
}

export function guardarUltimaPagina(s: KeyValue, p: string): void {
  s.setItem(CHAVE_PAGINA, p)
}
