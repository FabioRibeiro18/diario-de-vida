export type ParteCasa = 'lista' | 'despensa' | 'ementa' | 'receitas' | 'lojas' | 'apagao' | 'partilha'

export const PARTES_CASA: { id: ParteCasa; nome: string }[] = [
  { id: 'lista', nome: 'Lista de compras' },
  { id: 'despensa', nome: 'Despensa' },
  { id: 'ementa', nome: 'Ementa' },
  { id: 'receitas', nome: 'Receitas' },
  { id: 'lojas', nome: 'Lojas' },
  { id: 'apagao', nome: 'Plano Apagão' },
  { id: 'partilha', nome: 'Partilha' },
]

/** Partes que existem: Receitas e Partilha só quando a app as fornece; o Plano Apagão só depois de ativado nas definições. */
export function partesCasa(opcoes: { receitas: boolean; partilha: boolean; apagao?: boolean }): { id: ParteCasa; nome: string }[] {
  return PARTES_CASA.filter((p) => (p.id !== 'receitas' || opcoes.receitas) && (p.id !== 'partilha' || opcoes.partilha) && (p.id !== 'apagao' || opcoes.apagao === true))
}

export function SubmenuCasa({ parte, partes, onEscolher }: { parte: ParteCasa; partes: { id: ParteCasa; nome: string }[]; onEscolher: (p: ParteCasa) => void }) {
  return (
    <div className="lateral-sub" role="group" aria-label="Partes de Casa">
      {partes.map((o) => (
        <button type="button" key={o.id} className="lateral-item" aria-current={parte === o.id ? 'page' : undefined} onClick={() => onEscolher(o.id)}>{o.nome}</button>
      ))}
    </div>
  )
}
