import { somarDias } from '../dados/resumoDia'
import { lerPlano } from '../passadeira/passadeira'

export type Evento = { tipo: 'treino' | 'pesagem' | 'pessoal' | 'google'; id?: string; data: string; inicio: string; dataFim: string; fim: string; titulo: string; detalhes: string; repete?: Repeticao }
export type Preferencias = { treino?: { hora?: unknown }; pesoSemana?: { enabled?: unknown; dia?: unknown; hora?: unknown } } | null

function hora(v: unknown, reserva: string): string {
  return typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : reserva
}

export function fimDoEvento(data: string, inicio: string, minutos: number): { data: string; hora: string } {
  const [h, m] = inicio.split(':').map(Number)
  const total = h * 60 + m + minutos
  return {
    data: somarDias(data, Math.floor(total / 1440)),
    hora: `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`,
  }
}

const virgula = (n: number) => String(n).replace('.', ',')

function diaDaSemana(data: string): number {
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d).getDay()
}

export const REPETICOES = [
  { id: 'semanal', nome: 'Todas as semanas' },
  { id: 'mensal', nome: 'Todos os meses' },
  { id: 'anual', nome: 'Todos os anos' },
] as const

export type Repeticao = (typeof REPETICOES)[number]['id']

export type EventoPessoal = { id: string; titulo: string; data: string; inicio: string; minutos: number; notas: string; repete?: Repeticao }

// Quantas vezes futuras se mostram: o suficiente para os avisos e para ver o que vem aí.
const OCORRENCIAS: Record<Repeticao, number> = { semanal: 8, mensal: 3, anual: 1 }

// Num mês sem aquele dia (31, ou 29 de fevereiro) fica o último dia do mês.
function somarMeses(data: string, meses: number): string {
  const [a, m, d] = data.split('-').map(Number)
  const ultimo = new Date(a, m - 1 + meses + 1, 0)
  return somarDias(`${ultimo.getFullYear()}-${String(ultimo.getMonth() + 1).padStart(2, '0')}-01`, Math.min(d, ultimo.getDate()) - 1)
}

export function proximasDatas(e: Pick<EventoPessoal, 'data' | 'repete'>, hoje: string): string[] {
  if (!e.repete) return e.data >= hoje ? [e.data] : []
  const datas: string[] = []
  const passo = (i: number) => (e.repete === 'semanal' ? somarDias(e.data, 7 * i) : somarMeses(e.data, e.repete === 'mensal' ? i : 12 * i))
  for (let i = 0; datas.length < OCORRENCIAS[e.repete] && i < 5000; i += 1) {
    const d = passo(i)
    if (d >= hoje) datas.push(d)
  }
  return datas
}

export function validarPessoais(v: unknown): EventoPessoal[] {
  if (!Array.isArray(v)) return []
  return v.filter((e): e is EventoPessoal => !!e && typeof e.id === 'string' && typeof e.titulo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String(e.data)) && /^\d{2}:\d{2}$/.test(String(e.inicio)))
}

export function novoEventoPessoal(c: { titulo: string; data: string; inicio: string; minutos: string; notas: string; repete?: string }, hoje: string, id: string): { evento: EventoPessoal } | { erro: string } {
  const titulo = c.titulo.replace(/\s+/g, ' ').trim()
  if (!titulo) return { erro: 'Escreve o título do evento.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.data) || c.data < hoje) return { erro: 'Escolhe uma data de hoje em diante.' }
  if (!/^\d{2}:\d{2}$/.test(c.inicio)) return { erro: 'Escolhe a hora do evento.' }
  const minutos = Number(c.minutos)
  if (!Number.isInteger(minutos) || minutos < 5 || minutos > 1440) return { erro: 'A duração deve estar entre 5 e 1440 minutos.' }
  const repete = REPETICOES.find((r) => r.id === c.repete)?.id
  return { evento: { id, titulo, data: c.data, inicio: c.inicio, minutos, notas: c.notas.trim(), ...(repete ? { repete } : {}) } }
}

export function recolherEventos(plano: string | null, prefs: Preferencias, hoje: string, pessoais: EventoPessoal[] = []): Evento[] {
  const eventos: Evento[] = []
  for (const e of pessoais) {
    for (const data of proximasDatas(e, hoje)) {
      const fim = fimDoEvento(data, e.inicio, e.minutos)
      eventos.push({ tipo: 'pessoal', id: e.id, data, inicio: e.inicio, dataFim: fim.data, fim: fim.hora, titulo: e.titulo, detalhes: e.notas, ...(e.repete ? { repete: e.repete } : {}) })
    }
  }
  const horaTreino = hora(prefs?.treino?.hora, '18:00')
  for (const s of plano ? lerPlano(plano, hoje) : []) {
    if (s.data < hoje || s.descanso) continue
    const fim = fimDoEvento(s.data, horaTreino, Math.max(10, s.minutos ?? 30))
    eventos.push({
      tipo: 'treino',
      data: s.data,
      inicio: horaTreino,
      dataFim: fim.data,
      fim: fim.hora,
      titulo: s.distancia ? `Treino · ${virgula(s.distancia)} km` : 'Treino',
      detalhes: [s.distancia ? `${virgula(s.distancia)} km` : '', s.minutos ? `${s.minutos} min` : '', 'Plano semanal do Diário de Vida'].filter(Boolean).join(' · '),
    })
  }
  const peso = prefs?.pesoSemana
  if (peso && peso.enabled !== false) {
    const alvo = Number(peso.dia)
    const horaPeso = hora(peso.hora, '09:00')
    for (let i = 0; i < 14; i += 1) {
      const data = somarDias(hoje, i)
      if (diaDaSemana(data) !== alvo) continue
      const fim = fimDoEvento(data, horaPeso, 15)
      eventos.push({ tipo: 'pesagem', data, inicio: horaPeso, dataFim: fim.data, fim: fim.hora, titulo: 'Pesagem semanal', detalhes: 'Registo do peso no Diário de Vida' })
    }
  }
  return eventos.sort((a, b) => `${a.data}${a.inicio}`.localeCompare(`${b.data}${b.inicio}`)).slice(0, 30)
}

function digitos(s: string): string {
  return s.replace(/\D/g, '')
}

export function urlGoogle(e: Evento): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.titulo,
    dates: `${digitos(e.data)}T${digitos(e.inicio)}00/${digitos(e.dataFim)}T${digitos(e.fim)}00`,
    details: e.detalhes,
    ctz: 'Europe/Lisbon',
  })
  return `https://calendar.google.com/calendar/render?${params}`
}

function escaparIcs(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

// Linhas com mais de 75 bytes têm de continuar na linha seguinte (RFC 5545).
function dobrar(linha: string): string {
  const enc = new TextEncoder()
  const partes: string[] = []
  let atual = ''
  let bytes = 0
  for (const c of linha) {
    const n = enc.encode(c).length
    if (bytes + n > (partes.length ? 74 : 75)) {
      partes.push(atual)
      atual = ''
      bytes = 0
    }
    atual += c
    bytes += n
  }
  partes.push(atual)
  return partes.join('\r\n ')
}

export function gerarIcs(eventos: Evento[], agora: Date = new Date()): string {
  const carimbo = agora.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const linhas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Diario de Vida//PT-PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Diário de Vida', 'X-WR-TIMEZONE:Europe/Lisbon',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Lisbon',
    'BEGIN:STANDARD', 'DTSTART:19701025T020000', 'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0000', 'TZNAME:WET', 'END:STANDARD',
    'BEGIN:DAYLIGHT', 'DTSTART:19700329T010000', 'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3', 'TZOFFSETFROM:+0000', 'TZOFFSETTO:+0100', 'TZNAME:WEST', 'END:DAYLIGHT',
    'END:VTIMEZONE',
  ]
  for (const e of eventos) {
    linhas.push(
      'BEGIN:VEVENT',
      `UID:dv-${e.tipo}-${e.id ?? e.data}${e.repete ? `-${e.data}` : ''}@diariodevida.local`,
      `DTSTAMP:${carimbo}`,
      `DTSTART;TZID=Europe/Lisbon:${digitos(e.data)}T${digitos(e.inicio)}00`,
      `DTEND;TZID=Europe/Lisbon:${digitos(e.dataFim)}T${digitos(e.fim)}00`,
      `SUMMARY:${escaparIcs(e.titulo)}`,
      `DESCRIPTION:${escaparIcs(e.detalhes)}`,
      'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${escaparIcs(e.titulo)}`, 'END:VALARM',
      'END:VEVENT',
    )
  }
  linhas.push('END:VCALENDAR')
  return `${linhas.map(dobrar).join('\r\n')}\r\n`
}
