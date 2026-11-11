import { ENTRADAS, GRUPOS_DESPESA, NEUTRAS, categoriasDe, type EstadoFinancas, type Tipo } from './movimentos'

// As opções da lista de categorias, agrupadas para se encontrar depressa o que se procura.
export function OpcoesCategoria({ estado, tipo }: { estado: EstadoFinancas; tipo: Tipo }) {
  const opcoes = (cs: readonly string[]) => cs.map((c) => <option key={c} value={c}>{c}</option>)
  const proprias = categoriasDe(estado, tipo).filter((c) => !(GRUPOS_DESPESA.some(([, cs]) => (cs as readonly string[]).includes(c)) || (ENTRADAS as readonly string[]).includes(c) || (NEUTRAS as readonly string[]).includes(c)))
  return (
    <>
      {tipo === 'entrada'
        ? <optgroup label="Entradas">{opcoes(ENTRADAS)}</optgroup>
        : GRUPOS_DESPESA.map(([grupo, cs]) => <optgroup key={grupo} label={grupo}>{opcoes(cs)}</optgroup>)}
      {proprias.length ? <optgroup label="Criadas por ti">{opcoes(proprias)}</optgroup> : null}
      <optgroup label="Não contam">{opcoes(NEUTRAS)}</optgroup>
    </>
  )
}
