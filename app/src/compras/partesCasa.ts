export type ParteCasa = 'lista' | 'despensa' | 'ementa' | 'receitas' | 'evitar' | 'lojas' | 'apagao' | 'prendas' | 'partilha'

export const PARTES_CASA: { id: ParteCasa; nome: string }[] = [
  { id: 'lista', nome: 'Lista de compras' },
  { id: 'despensa', nome: 'Despensa' },
  { id: 'ementa', nome: 'Ementa' },
  { id: 'receitas', nome: 'Receitas' },
  { id: 'evitar', nome: 'Não gostamos' },
  { id: 'lojas', nome: 'Lojas' },
  { id: 'apagao', nome: 'Plano Apagão' },
  { id: 'prendas', nome: 'Prendas de Natal' },
  { id: 'partilha', nome: 'Partilha' },
]

/** Partes que existem: Receitas e Partilha só quando a app as fornece; o Plano Apagão e as Prendas de Natal só depois de ativados nas definições. */
export function partesCasa(opcoes: { receitas: boolean; partilha: boolean; apagao?: boolean; prendas?: boolean }): { id: ParteCasa; nome: string }[] {
  return PARTES_CASA.filter((p) => (p.id !== 'receitas' || opcoes.receitas) && (p.id !== 'partilha' || opcoes.partilha) && (p.id !== 'apagao' || opcoes.apagao === true) && (p.id !== 'prendas' || opcoes.prendas === true))
}
