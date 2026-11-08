export type ParteCasa = 'lista' | 'despensa' | 'ementa' | 'receitas' | 'lojas' | 'partilha'

export const PARTES_CASA: { id: ParteCasa; nome: string }[] = [
  { id: 'lista', nome: 'Lista de compras' },
  { id: 'despensa', nome: 'Despensa' },
  { id: 'ementa', nome: 'Ementa' },
  { id: 'receitas', nome: 'Receitas' },
  { id: 'lojas', nome: 'Lojas' },
  { id: 'partilha', nome: 'Partilha' },
]

/** Partes que existem: Receitas e Partilha só quando a app as fornece. */
export function partesCasa(opcoes: { receitas: boolean; partilha: boolean }): { id: ParteCasa; nome: string }[] {
  return PARTES_CASA.filter((p) => (p.id !== 'receitas' || opcoes.receitas) && (p.id !== 'partilha' || opcoes.partilha))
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
