import { CATEGORIAS, normalizar } from './lista'

export type Filtro = { texto: string; loja: string; cat: string }
export const FILTRO_VAZIO: Filtro = { texto: '', loja: '', cat: '' }
// valor do seletor para os produtos sem loja escolhida
export const SEM_LOJA = '—sem-loja—'

const limpo = (s: string) => normalizar(s).trim()

/** O texto procura no nome, na loja e no tipo; os seletores restringem à loja e ao tipo exatos. */
export function passaFiltro(f: Filtro, nome: string, cat: string, loja: string): boolean {
  if (f.cat && cat !== f.cat) return false
  if (f.loja === SEM_LOJA ? !!loja.trim() : f.loja && limpo(loja) !== limpo(f.loja)) return false
  const t = limpo(f.texto)
  if (!t) return true
  const tipo = CATEGORIAS.find((c) => c.id === cat)?.nome ?? ''
  return [nome, loja, tipo].some((s) => limpo(s).includes(t))
}

export const filtroAtivo = (f: Filtro) => !!(f.texto.trim() || f.loja || f.cat)

type Props = { filtro: Filtro; onMudar: (f: Filtro) => void; lojas: string[]; onde: string }

export function FiltroProdutos({ filtro, onMudar, lojas, onde }: Props) {
  return (
    <div className="filtro-produtos" role="search" aria-label={`Procurar na ${onde}`}>
      <input type="search" autoComplete="off" aria-label={`Procurar produto na ${onde}`} placeholder="Procurar produto, loja ou tipo…" value={filtro.texto} onChange={(e) => onMudar({ ...filtro, texto: e.target.value })} />
      <select aria-label={`Filtrar a ${onde} por loja`} value={filtro.loja} onChange={(e) => onMudar({ ...filtro, loja: e.target.value })}>
        <option value="">Todas as lojas</option>
        {lojas.map((n) => <option key={n} value={n}>{n}</option>)}
        <option value={SEM_LOJA}>Sem loja</option>
      </select>
      <select aria-label={`Filtrar a ${onde} por tipo`} value={filtro.cat} onChange={(e) => onMudar({ ...filtro, cat: e.target.value })}>
        <option value="">Todos os tipos</option>
        {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
      </select>
      {filtroAtivo(filtro) ? <button type="button" className="sugestao" onClick={() => onMudar(FILTRO_VAZIO)}>Limpar</button> : null}
    </div>
  )
}
