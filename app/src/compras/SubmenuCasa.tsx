import type { ParteCasa } from './partesCasa'

export function SubmenuCasa({ parte, partes, onEscolher }: { parte: ParteCasa; partes: { id: ParteCasa; nome: string }[]; onEscolher: (p: ParteCasa) => void }) {
  return (
    <div className="lateral-sub" role="group" aria-label="Partes de Casa">
      {partes.map((o) => (
        <button type="button" key={o.id} className="lateral-item" aria-current={parte === o.id ? 'page' : undefined} onClick={() => onEscolher(o.id)}>{o.nome}</button>
      ))}
    </div>
  )
}
