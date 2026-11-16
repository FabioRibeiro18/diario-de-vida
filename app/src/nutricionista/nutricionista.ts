import type { CamposReceita } from '../receitas/receitas'

export type TipoDica = 'indicacao' | 'receita' | 'rotina'

export type Dica = {
  id: string
  user_id: string
  tipo: TipoDica
  titulo: string
  ingredientes: string
  texto: string
  /** Dia em que a nutricionista enviou (AAAA-MM-DD). */
  enviado_em: string | null
  ordem: number
  /** A receita criada com «Adicionar às Receitas»; null enquanto não foi adicionada. */
  receita_id: string | null
  criado_em: string
}

export type NutricionistaApi = {
  listar: () => Promise<Dica[]>
  /** Copia a receita para a página Receitas e marca a dica como adicionada. */
  adicionarReceita: (dica: Dica) => Promise<Dica>
  /** Ids das tarefas da rotina que quem está a usar a app marcou nesse dia. */
  lerRotina: (dia: string) => Promise<string[]>
  guardarRotina: (dia: string, feitos: string[]) => Promise<void>
}

/** Marca ou desmarca uma tarefa, sem repetir ids. */
export function alternar(feitos: string[], id: string): string[] {
  return feitos.includes(id) ? feitos.filter((x) => x !== id) : [...feitos, id]
}

export function ordenarDicas(dicas: Dica[]): Dica[] {
  return [...dicas].sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo, 'pt', { sensitivity: 'base' }))
}

export function separar(dicas: Dica[]): { rotina: Dica[]; indicacoes: Dica[]; receitas: Dica[] } {
  const ordenadas = ordenarDicas(dicas)
  const de = (t: TipoDica) => ordenadas.filter((d) => d.tipo === t)
  return { rotina: de('rotina'), indicacoes: de('indicacao'), receitas: de('receita') }
}

export function formatarEnvio(data: string | null): string {
  if (!data) return ''
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Campos da receita nova: o texto da nutricionista vai para as notas, com a origem à cabeça. */
export function paraReceita(d: Dica): CamposReceita {
  const origem = d.enviado_em ? `Receita da nutricionista (${formatarEnvio(d.enviado_em)}).` : 'Receita da nutricionista.'
  return {
    nome: d.titulo,
    ingredientes: d.ingredientes,
    notas: d.texto ? `${origem}\n\n${d.texto}` : origem,
    nota_dono: null,
    nota_par: null,
  }
}
