import { somarDias } from '../dados/resumoDia'

export type EstadoTema = 'ativo' | 'pausado' | 'resolvido'

export type Tema = {
  id: string
  user_id: string
  partilhado: boolean
  titulo: string
  descricao: string
  contacto: string
  estado: EstadoTema
  frequencia_dias: number
  proxima_verificacao: string | null
  aviso_email: boolean
  criado_em: string
  atualizado_em: string
}

export type NotaTema = {
  id: string
  tema_id: string
  user_id: string
  data: string
  texto: string
  origem: 'app' | 'hermes'
  criado_em: string
}

export type NovoTema = Pick<Tema, 'titulo' | 'descricao' | 'contacto' | 'frequencia_dias' | 'proxima_verificacao' | 'partilhado' | 'aviso_email'>

export type TemasApi = {
  listar: () => Promise<{ temas: Tema[]; notas: NotaTema[] }>
  criar: (t: NovoTema) => Promise<Tema>
  alterar: (id: string, patch: Partial<NovoTema & { estado: EstadoTema }>) => Promise<Tema>
  apagar: (id: string) => Promise<void>
  registarNota: (temaId: string, data: string, texto: string) => Promise<NotaTema>
}

export const FREQUENCIAS = [
  { dias: 7, nome: 'Todas as semanas' },
  { dias: 14, nome: 'De 15 em 15 dias' },
  { dias: 30, nome: 'Todos os meses' },
  { dias: 90, nome: 'De 3 em 3 meses' },
]

export function nomeFrequencia(dias: number): string {
  return FREQUENCIAS.find((f) => f.dias === dias)?.nome ?? `De ${dias} em ${dias} dias`
}

/** Depois de registar um ponto de situação, a próxima verificação passa para essa data mais a frequência. */
export function proximaDepoisDe(data: string, frequenciaDias: number): string {
  return somarDias(data, frequenciaDias)
}

export type Prazo = { tipo: 'atrasado' | 'hoje' | 'breve' | 'futuro'; dias: number } | null

export function prazoDe(tema: Pick<Tema, 'estado' | 'proxima_verificacao'>, hoje: string): Prazo {
  if (tema.estado !== 'ativo' || !tema.proxima_verificacao) return null
  const dias = Math.round((Date.parse(`${tema.proxima_verificacao}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86_400_000)
  if (dias < 0) return { tipo: 'atrasado', dias }
  if (dias === 0) return { tipo: 'hoje', dias }
  return { tipo: dias <= 7 ? 'breve' : 'futuro', dias }
}

export function textoPrazo(p: Prazo): string {
  if (!p) return ''
  if (p.tipo === 'atrasado') return p.dias === -1 ? 'Verificação em atraso há 1 dia' : `Verificação em atraso há ${-p.dias} dias`
  if (p.tipo === 'hoje') return 'Verificar hoje'
  return p.dias === 1 ? 'Verificar amanhã' : `Verificar daqui a ${p.dias} dias`
}

/** Temas que pedem atenção hoje: ativos com verificação para hoje ou em atraso. */
export function temasDevidos(temas: Tema[], hoje: string): Tema[] {
  return temas.filter((t) => {
    const p = prazoDe(t, hoje)
    return p?.tipo === 'atrasado' || p?.tipo === 'hoje'
  })
}

const ORDEM_ESTADO: Record<EstadoTema, number> = { ativo: 0, pausado: 1, resolvido: 2 }

/** Ativos primeiro, pela próxima verificação (os sem data no fim); depois pausados e resolvidos. */
export function ordenarTemas(temas: Tema[]): Tema[] {
  return [...temas].sort((a, b) => {
    const e = ORDEM_ESTADO[a.estado] - ORDEM_ESTADO[b.estado]
    if (e) return e
    const pa = a.proxima_verificacao ?? '9999-12-31'
    const pb = b.proxima_verificacao ?? '9999-12-31'
    return pa < pb ? -1 : pa > pb ? 1 : a.titulo.localeCompare(b.titulo, 'pt')
  })
}

/** Notas de um tema, da mais recente para a mais antiga. */
export function notasDe(notas: NotaTema[], temaId: string): NotaTema[] {
  return notas
    .filter((n) => n.tema_id === temaId)
    .sort((a, b) => (a.data === b.data ? b.criado_em.localeCompare(a.criado_em) : b.data.localeCompare(a.data)))
}

export function formatarData(data: string): string {
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function dataCurta(data: string): string {
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' }).replace('.', '')
}
