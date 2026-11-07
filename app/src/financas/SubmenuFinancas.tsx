export type ParteFinancas = 'geral' | 'objetivos' | 'emprestimos' | 'investimentos' | 'estatisticas' | 'certificados'

const OPCOES: { id: Exclude<ParteFinancas, 'geral'>; nome: string }[] = [
  { id: 'objetivos', nome: 'Objetivos' },
  { id: 'emprestimos', nome: 'Empréstimos' },
  { id: 'investimentos', nome: 'Investimentos' },
  { id: 'certificados', nome: 'Certificados de Aforro' },
  { id: 'estatisticas', nome: 'Gráficos e estatísticas' },
]

export function SubmenuFinancas({ parte, onEscolher }: { parte: ParteFinancas; onEscolher: (p: ParteFinancas) => void }) {
  return (
    <div className="lateral-sub" role="group" aria-label="Partes das Finanças">
      {OPCOES.map((o) => (
        <button type="button" key={o.id} className="lateral-item" aria-current={parte === o.id ? 'page' : undefined} onClick={() => onEscolher(o.id)}>{o.nome}</button>
      ))}
    </div>
  )
}
