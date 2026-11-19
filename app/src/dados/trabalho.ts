import type { DayData } from './dayStore'
import type { DiaDatado } from './pesoSono'

// Mesmas regras da app antiga, para o saldo ser igual nas duas.
// Primeiro dia com registos de trabalho: carregar histórico e calendário a partir daqui.
export const REGISTOS_INICIO = '2026-03-04'
// O banco de horas só soma a partir daqui.
export const BANCO_INICIO = '2026-11-14' // reset do banco de horas a 14/11/2026 (antes: 2026-03-04)
let inicioBanco = BANCO_INICIO
// Só para os testes, que usam dias anteriores ao reset.
export function definirInicioBanco(data: string = BANCO_INICIO) { inicioBanco = data }
const JORNADA_MIN = 480
const ALMOCO_PADRAO_MIN = 60

export function paraMinutos(t: unknown): number | null {
  if (typeof t !== 'string' || !t.includes(':')) return null
  const partes = t.split(':').map(Number)
  if (partes.length !== 2 || partes.some(Number.isNaN)) return null
  return partes[0] * 60 + partes[1]
}

export function minutosDeAlmoco(d: DayData): number {
  const inicio = paraMinutos(d.lunchStart)
  const fim = paraMinutos(d.lunchEnd)
  return inicio !== null && fim !== null ? Math.max(0, fim - inicio) : ALMOCO_PADRAO_MIN
}

export function saidaIdeal(d: DayData): string | null {
  const entrada = paraMinutos(d.workStart)
  if (entrada === null) return null
  const total = entrada + JORNADA_MIN + minutosDeAlmoco(d)
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

// Folga gasta um dia inteiro do banco de horas; férias não mexem no banco.
export type Ausencia = 'folga' | 'ferias'
export const AUSENCIAS: { valor: Ausencia; nome: string }[] = [
  { valor: 'folga', nome: 'Folga (−8h no banco)' },
  { valor: 'ferias', nome: 'Férias' },
]

export function lerAusencia(d: DayData): Ausencia | null {
  return d.workOff === 'folga' || d.workOff === 'ferias' ? d.workOff : null
}

export type DiaTrabalho = { trabalhado: number; saldo: number; invalido: boolean; etiqueta: string; ausencia?: Ausencia }

// Com a data, um fim de semana ou feriado não tem jornada: tudo o que se trabalha é extra.
export function calcularDia(d: DayData, data?: string): DiaTrabalho | null {
  const jornada = data && diaSemTrabalho(data) ? 0 : JORNADA_MIN
  const ausencia = lerAusencia(d)
  if (ausencia === 'folga') return { trabalhado: 0, saldo: -jornada, invalido: false, etiqueta: 'Folga', ausencia }
  if (ausencia === 'ferias') return { trabalhado: 0, saldo: 0, invalido: false, etiqueta: 'Férias', ausencia }
  const entrada = paraMinutos(d.workStart)
  const saida = paraMinutos(d.workEnd)
  if (entrada === null || saida === null) return null
  const liquido = saida - entrada - minutosDeAlmoco(d)
  const trabalhado = Math.max(0, liquido)
  const etiqueta = trabalhado > 540 ? 'Dia muito longo' : trabalhado >= 480 ? 'Dentro do horário' : trabalhado > 0 ? 'Dia curto' : ''
  return { trabalhado, saldo: liquido - jornada, invalido: liquido < 0, etiqueta }
}

export function bancoDeHoras(dias: DiaDatado[]): { totalMin: number; dias: number } {
  let totalMin = 0
  let contagem = 0
  for (const { data, dados } of dias) {
    if (data < inicioBanco) continue
    const dia = calcularDia(dados, data)
    if (!dia || dia.invalido || dia.ausencia === 'ferias') continue
    totalMin += dia.saldo
    contagem += 1
  }
  return { totalMin, dias: contagem }
}

export type LinhaTrabalho = {
  data: string
  entrada: string
  saida: string
  almoco: number
  dia: DiaTrabalho | null
}

// Dias de um mês (AAAA-MM) com entrada ou saída registada, do mais recente para o mais antigo.
export function diasDoMes(dias: DiaDatado[], mes: string) {
  const linhas: LinhaTrabalho[] = []
  let trabalhado = 0
  let saldo = 0
  let contados = 0
  let folgas = 0
  let ferias = 0
  for (const { data, dados } of dias) {
    if (!data.startsWith(`${mes}-`)) continue
    const entrada = typeof dados.workStart === 'string' ? dados.workStart : ''
    const saida = typeof dados.workEnd === 'string' ? dados.workEnd : ''
    const dia = calcularDia(dados, data)
    if (!entrada && !saida && !dia?.ausencia) continue
    if (dia?.ausencia === 'folga') folgas += 1
    else if (dia?.ausencia === 'ferias') ferias += 1
    if (dia && !dia.invalido && data >= inicioBanco) {
      trabalhado += dia.trabalhado
      saldo += dia.saldo
      if (!dia.ausencia) contados += 1
    }
    linhas.push({ data, entrada, saida, almoco: minutosDeAlmoco(dados), dia })
  }
  linhas.sort((a, b) => b.data.localeCompare(a.data))
  return { linhas, trabalhado, saldo, contados, folgas, ferias }
}

// Dias de férias marcados num ano (AAAA).
export function feriasNoAno(dias: DiaDatado[], ano: string): number {
  return dias.filter((d) => d.data.startsWith(`${ano}-`) && lerAusencia(d.dados) === 'ferias').length
}

function paraTexto(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Domingo de Páscoa (calendário gregoriano, algoritmo de Meeus).
export function pascoa(ano: number): string {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return paraTexto(new Date(ano, mes - 1, dia, 12))
}

const FERIADOS_FIXOS: Record<string, string> = {
  '01-01': 'Ano Novo',
  '04-25': 'Dia da Liberdade',
  '05-01': 'Dia do Trabalhador',
  '06-10': 'Dia de Portugal',
  '06-13': 'Santo António (Lisboa)',
  '08-15': 'Assunção de Nossa Senhora',
  '10-05': 'Implantação da República',
  '11-01': 'Todos os Santos',
  '12-01': 'Restauração da Independência',
  '12-08': 'Imaculada Conceição',
  '12-25': 'Natal',
}

// Feriados nacionais obrigatórios e o municipal de Lisboa; o Carnaval não é obrigatório.
export function feriado(data: string): string | null {
  const fixo = FERIADOS_FIXOS[data.slice(5)]
  if (fixo) return fixo
  const ano = Number(data.slice(0, 4))
  const p = new Date(`${pascoa(ano)}T12:00`)
  const mais = (n: number) => paraTexto(new Date(p.getFullYear(), p.getMonth(), p.getDate() + n, 12))
  if (data === mais(-2)) return 'Sexta-feira Santa'
  if (data === mais(0)) return 'Páscoa'
  if (data === mais(60)) return 'Corpo de Deus'
  return null
}

// Nome do dia em que não se trabalha (feriado ou fim de semana), ou null num dia útil.
export function diaSemTrabalho(data: string): string | null {
  const f = feriado(data)
  if (f) return f
  const semana = new Date(`${data}T12:00`).getDay()
  return semana === 0 || semana === 6 ? 'Descanso' : null
}

// Dias úteis (sem fins de semana nem feriados) entre duas datas AAAA-MM-DD, inclusive.
export function diasUteis(de: string, ate: string): string[] {
  const lista: string[] = []
  const d = new Date(`${de}T12:00`)
  const fim = new Date(`${ate}T12:00`)
  while (d <= fim && lista.length < 366) {
    const t = paraTexto(d)
    if (!diaSemTrabalho(t)) lista.push(t)
    d.setDate(d.getDate() + 1)
  }
  return lista
}

export function formatarHoras(min: number): string {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`
}

export function formatarSaldo(min: number): string {
  const abs = Math.abs(min)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `${min < 0 ? '-' : '+'}${h}h${m ? `${m}m` : ''}`
}

// ── Horas extra com indicação de projeto / desenvolvimento ──
// Guardadas no dia em `extraWork` (mesmo formato na app antiga). Não mexem no banco de horas.
export type TipoExtra = 'projeto' | 'desenvolvimento'
export const TIPOS_EXTRA: { valor: TipoExtra; nome: string }[] = [
  { valor: 'projeto', nome: 'Projeto' },
  { valor: 'desenvolvimento', nome: 'Desenvolvimento' },
]
export type HoraExtra = { id: string; tipo: TipoExtra; nome: string; mins: number; nota: string }

export function lerHorasExtra(d: DayData): HoraExtra[] {
  if (!Array.isArray(d.extraWork)) return []
  return d.extraWork.flatMap((e: unknown) => {
    if (!e || typeof e !== 'object') return []
    const r = e as Record<string, unknown>
    const mins = Number(r.mins)
    if (!Number.isFinite(mins) || mins <= 0) return []
    return [{
      id: typeof r.id === 'string' ? r.id : String(mins),
      tipo: r.tipo === 'desenvolvimento' ? 'desenvolvimento' : 'projeto',
      nome: typeof r.nome === 'string' ? r.nome : '',
      mins,
      nota: typeof r.nota === 'string' ? r.nota : '',
    }]
  })
}

// Aceita "1:30", "1h30", "1,5", "2" ou "90m"; devolve minutos (0 se não perceber).
export function lerDuracao(texto: string): number {
  const s = texto.trim().toLowerCase().replace(',', '.')
  let m = s.match(/^(\d{1,2})\s*[:h]\s*(\d{1,2})?$/)
  if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0)
  m = s.match(/^(\d{1,3})\s*m(in)?$/)
  if (m) return Number(m[1])
  return /^\d*\.?\d+$/.test(s) ? Math.round(Number(s) * 60) : 0
}

// Total de horas extra num mês (AAAA-MM), por tipo e projeto, do maior para o menor.
export function horasExtraDoMes(dias: DiaDatado[], mes: string) {
  const grupos = new Map<string, { tipo: TipoExtra; nome: string; mins: number }>()
  let total = 0
  for (const { data, dados } of dias) {
    if (!data.startsWith(`${mes}-`)) continue
    for (const e of lerHorasExtra(dados)) {
      const chave = `${e.tipo}|${e.nome.trim().toLowerCase()}`
      const g = grupos.get(chave) ?? { tipo: e.tipo, nome: e.nome.trim(), mins: 0 }
      g.mins += e.mins
      grupos.set(chave, g)
      total += e.mins
    }
  }
  return { total, grupos: [...grupos.values()].sort((a, b) => b.mins - a.mins) }
}

// ── Exercício ──
