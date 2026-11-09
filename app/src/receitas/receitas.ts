export type Nota = 1 | 2 | 3 | 4 | 5

export type Receita = {
  id: string
  user_id: string
  nome: string
  ingredientes: string
  notas: string
  /** Nota de quem criou a receita. */
  nota_dono: Nota | null
  /** Nota da outra pessoa da casa. */
  nota_par: Nota | null
  criado_em: string
  atualizado_em: string
}

export type CamposReceita = Pick<Receita, 'nome' | 'ingredientes' | 'notas' | 'nota_dono' | 'nota_par'>

export type ReceitasApi = {
  listar: () => Promise<Receita[]>
  criar: (r: CamposReceita) => Promise<Receita>
  alterar: (id: string, r: CamposReceita) => Promise<Receita>
  apagar: (id: string) => Promise<void>
}

export type Ordem = 'recentes' | 'nota' | 'alfabetica'

/** As notas vistas por quem está a usar a app: a sua e a do par. */
export function notasDe(r: Receita, eu: string): { minha: Nota | null; par: Nota | null } {
  return r.user_id === eu ? { minha: r.nota_dono, par: r.nota_par } : { minha: r.nota_par, par: r.nota_dono }
}

/** Converte de volta para as colunas da tabela, que são relativas a quem criou a receita. */
export function paraColunas(dono: string, eu: string, minha: Nota | null, par: Nota | null): Pick<Receita, 'nota_dono' | 'nota_par'> {
  return dono === eu ? { nota_dono: minha, nota_par: par } : { nota_dono: par, nota_par: minha }
}

/** Média das notas preenchidas; null se não houver nenhuma. */
export function media(r: Pick<Receita, 'nota_dono' | 'nota_par'>): number | null {
  const ns = [r.nota_dono, r.nota_par].filter((n): n is Nota => n !== null)
  return ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null
}

/** Etiqueta só quando as duas notas estão preenchidas. */
export function etiqueta(r: Pick<Receita, 'nota_dono' | 'nota_par'>): string | null {
  if (r.nota_dono === null || r.nota_par === null) return null
  const m = (r.nota_dono + r.nota_par) / 2
  if (m >= 4.5) return 'adorámos'
  if (m >= 3.5) return 'gostámos'
  if (m >= 2.5) return 'assim-assim'
  return 'não gostámos'
}

export function formatarMedia(m: number): string {
  return m.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

export function linhasIngredientes(texto: string): string[] {
  return texto.split('\n').map((l) => l.trim()).filter(Boolean)
}

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Pesquisa pelo nome do prato ou por ingrediente, sem ligar a maiúsculas nem acentos. */
export function filtrar(receitas: Receita[], termo: string): Receita[] {
  const t = normalizar(termo.trim())
  if (!t) return receitas
  return receitas.filter((r) => normalizar(r.nome).includes(t) || normalizar(r.ingredientes).includes(t))
}

export function ordenar(receitas: Receita[], ordem: Ordem): Receita[] {
  const porNome = (a: Receita, b: Receita) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' })
  const porData = (a: Receita, b: Receita) => b.criado_em.localeCompare(a.criado_em)
  return [...receitas].sort((a, b) => {
    if (ordem === 'alfabetica') return porNome(a, b) || porData(a, b)
    if (ordem === 'nota') {
      // sem notas vão para o fim; empates pela mais recente
      const d = (media(b) ?? -1) - (media(a) ?? -1)
      return d || porData(a, b)
    }
    return porData(a, b) || porNome(a, b)
  })
}

export function formatarData(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' })
}
