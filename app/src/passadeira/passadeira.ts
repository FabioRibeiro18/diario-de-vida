import type { DayData, DayStore } from '../dados/dayStore'
import type { DiaDatado } from '../dados/pesoSono'
import { paraNumero } from '../dados/pesoSono'
import { dataLocal, somarDias } from '../dados/resumoDia'

export type Treino = { tempo: string; distancia: string; inclinacao: string }

function texto(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v) : ''
}

function num(v: unknown): number {
  return paraNumero(v) ?? 0
}

export function lerTreino(dia: DayData): Treino {
  return { tempo: texto(dia.treadmillTime), distancia: texto(dia.treadmillDistance), inclinacao: texto(dia.treadmillIncline) }
}

function treinou(dia: DayData | undefined): boolean {
  return !!dia && (num(dia.treadmillTime) > 0 || num(dia.treadmillDistance) > 0)
}

export function velocidade(minutos: number, km: number): number {
  return minutos > 0 && km > 0 ? km / (minutos / 60) : 0
}

export function ritmo(kmh: number): string | null {
  if (!kmh) return null
  const pace = 60 / kmh
  let m = Math.floor(pace)
  let s = Math.round((pace - m) * 60)
  if (s === 60) {
    m += 1
    s = 0
  }
  return `${m}:${String(s).padStart(2, '0')}`
}

// Mesma fórmula da app antiga (ACSM): caminhada abaixo de 7 km/h, corrida a partir daí.
export function calorias(minutos: number, km: number, inclinacao: number, pesoKg: number): number {
  if (!(pesoKg > 0 && minutos > 0 && km > 0)) return 0
  const kmh = km / (minutos / 60)
  const s = (kmh * 1000) / 60
  const g = inclinacao / 100
  const vo2 = kmh < 7 ? 0.1 * s + 1.8 * s * g : 0.2 * s + 0.9 * s * g
  return ((vo2 * pesoKg) / 1000) * 5 * minutos
}

export function ultimoPeso(dias: DiaDatado[]): number {
  for (let i = dias.length - 1; i >= 0; i -= 1) {
    const p = paraNumero(dias[i].dados.weight)
    if (p) return p
  }
  return 0
}

export type Estatisticas = { sessoes: number; km: number; minutos: number; melhorVelocidade: number; maiorDistancia: number; maisLongo: number; sequencia: number }

export function estatisticas(dias: DiaDatado[], hoje: string): Estatisticas {
  const porData = new Map(dias.map((d) => [d.data, d.dados]))
  const r: Estatisticas = { sessoes: 0, km: 0, minutos: 0, melhorVelocidade: 0, maiorDistancia: 0, maisLongo: 0, sequencia: 0 }
  for (const { dados } of dias) {
    if (!treinou(dados)) continue
    const t = num(dados.treadmillTime)
    const k = num(dados.treadmillDistance)
    r.sessoes += 1
    r.km += k
    r.minutos += t
    r.melhorVelocidade = Math.max(r.melhorVelocidade, velocidade(t, k))
    r.maiorDistancia = Math.max(r.maiorDistancia, k)
    r.maisLongo = Math.max(r.maisLongo, t)
  }
  // a sequência não se perde enquanto o treino de hoje ainda não foi feito
  let cursor = treinou(porData.get(hoje)) ? hoje : somarDias(hoje, -1)
  while (treinou(porData.get(cursor))) {
    r.sequencia += 1
    cursor = somarDias(cursor, -1)
  }
  return r
}

export function validarTreino(t: Treino): string | null {
  const limites: [string, number, string][] = [
    [t.tempo, 600, 'O tempo deve estar entre 0 e 600 minutos.'],
    [t.distancia, 100, 'A distância deve estar entre 0 e 100 km.'],
    [t.inclinacao, 30, 'A inclinação deve estar entre 0 e 30%.'],
  ]
  if (!t.tempo.trim() && !t.distancia.trim() && !t.inclinacao.trim()) return 'Preenche pelo menos um campo.'
  for (const [v, max, msg] of limites) {
    if (!v.trim()) continue
    const n = Number(v.replace(',', '.'))
    if (!Number.isFinite(n) || n < 0 || n > max) return msg
  }
  return null
}

export function treinoParaPatch(t: Treino): DayData {
  const norm = (v: string) => v.trim().replace(',', '.')
  return { treadmillTime: norm(t.tempo), treadmillDistance: norm(t.distancia), treadmillIncline: norm(t.inclinacao) }
}

export const TREINO_VAZIO: DayData = { treadmillTime: '', treadmillDistance: '', treadmillIncline: '' }

export function bateuRecorde(dias: DiaDatado[], data: string, km: number): boolean {
  const anterior = dias.filter((d) => d.data !== data).reduce((m, d) => Math.max(m, num(d.dados.treadmillDistance)), 0)
  return anterior > 0 && km > anterior
}

// ── Plano ──

export type SessaoPlano = { texto: string; data: string; minutos: number | null; velocidade: number | null; distancia: number | null; descanso: boolean }

const DIAS_SEMANA: [RegExp, number][] = [[/^seg/, 1], [/^ter/, 2], [/^qua/, 3], [/^qui/, 4], [/^sex/, 5], [/^s[áa]b/, 6], [/^dom/, 0]]

function dataDoDiaDaSemana(nome: string, hoje: string): string | null {
  const alvo = DIAS_SEMANA.find(([re]) => re.test(nome.toLowerCase()))?.[1]
  if (alvo === undefined) return null
  for (let i = 0; i < 7; i += 1) {
    const d = somarDias(hoje, i)
    const [a, m, dd] = d.split('-').map(Number)
    if (new Date(a, m - 1, dd).getDay() === alvo) return d
  }
  return null
}

function valores(linha: string, re: RegExp): number[] {
  return (linha.match(re) ?? [])
    .map((x) => Number.parseFloat(x.replace(/[^\d.,]/g, '').replace(',', '.')))
    .filter((n) => !Number.isNaN(n))
}

function maior(lista: number[]): number | null {
  return lista.length ? Math.max(...lista) : null
}

function dataDaLinha(linha: string, hoje: string): string | null {
  const iso = linha.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const dm = linha.match(/\b(\d{1,2})\/(\d{1,2})\b/)
  if (dm) {
    const ano = Number(hoje.slice(0, 4))
    const resto = `${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`
    const dias = (Date.parse(`${ano}-${resto}T00:00:00`) - Date.parse(`${hoje}T00:00:00`)) / 86_400_000
    if (dias > 183) return `${ano - 1}-${resto}`
    if (dias < -183) return `${ano + 1}-${resto}`
    return `${ano}-${resto}`
  }
  const dia = linha.match(/(?<![\p{L}])(segunda|terça|terca|quarta|quinta|sexta|s[áa]bado|domingo)(?:-feira)?(?![\p{L}])/iu)
  return dia ? dataDoDiaDaSemana(dia[1], hoje) : null
}

export function lerPlano(textoPlano: string, hoje: string): SessaoPlano[] {
  const comData: SessaoPlano[] = []
  for (const bruta of textoPlano.split(/\r?\n/)) {
    const linha = bruta.trim().replace(/^[-*•]\s*/, '').replace(/^\d+[.)]\s*/, '')
    if (!linha) continue
    const descanso = /descanso|repouso|folga/i.test(linha)
    const minutos = maior(valores(linha, /(\d+(?:[.,]\d+)?)\s*(?:min\b|minuto)/gi))
    const vel = maior(valores(linha, /(\d+(?:[.,]\d+)?)\s*km\s*\/?\s*h/gi))
    const distancia = maior(valores(linha, /(\d+(?:[.,]\d+)?)\s*km(?!\s*\/?\s*h)/gi))
    const data = dataDaLinha(linha, hoje)
    if (data) {
      comData.push({ texto: linha, data, minutos, velocidade: vel, distancia, descanso })
      continue
    }
    // linha sem data: detalhe da sessão anterior
    const ultima = comData[comData.length - 1]
    if (!ultima || descanso) continue
    if (distancia !== null) ultima.distancia = Math.max(ultima.distancia ?? 0, distancia)
    if (minutos !== null) ultima.minutos = Math.max(ultima.minutos ?? 0, minutos)
    if (vel !== null) ultima.velocidade = Math.max(ultima.velocidade ?? 0, vel)
  }

  const min = somarDias(hoje, -14)
  const max = somarDias(hoje, 14)
  const porData = new Map<string, SessaoPlano>()
  for (const s of comData) {
    if (s.data < min || s.data > max) continue
    const atual = porData.get(s.data)
    if (!atual) {
      porData.set(s.data, s)
      continue
    }
    if ((s.distancia ?? 0) > (atual.distancia ?? 0)) atual.distancia = s.distancia
    if ((s.minutos ?? 0) > (atual.minutos ?? 0)) atual.minutos = s.minutos
    if (s.descanso && !atual.distancia && !atual.minutos) atual.descanso = true
  }
  const ordenadas = [...porData.values()].sort((a, b) => a.data.localeCompare(b.data))
  if (ordenadas.length <= 7) return ordenadas
  const i = ordenadas.findIndex((s) => s.data >= hoje)
  const inicio = i < 0 ? ordenadas.length - 7 : Math.max(0, Math.min(i, ordenadas.length - 7))
  return ordenadas.slice(inicio, inicio + 7)
}

// O texto do plano começa pela data, que os ecrãs já mostram à parte.
export function descricaoSessao(s: SessaoPlano): string {
  return s.texto.replace(/^\d{4}-\d{2}-\d{2}\s*[:·-]?\s*/, '')
}

export type EstadoSessao = 'feito' | 'falhado' | 'hoje' | 'futuro' | 'descanso'

export function estadoDaSessao(s: SessaoPlano, dia: DayData | undefined, hoje: string): EstadoSessao {
  if (s.descanso) return 'descanso'
  if (treinou(dia)) return 'feito'
  if (s.data > hoje) return 'futuro'
  return s.data === hoje ? 'hoje' : 'falhado'
}

export function concluirSessao(s: SessaoPlano): DayData | null {
  const patch: DayData = {}
  if (s.minutos) patch.treadmillTime = String(s.minutos)
  if (s.distancia) patch.treadmillDistance = String(s.distancia)
  return Object.keys(patch).length ? patch : null
}

// ── Gerar plano a partir do histórico ──

export type Historico = {
  sessoes: number
  kmTotal: number
  minutosTotal: number
  velocidadeMedia: number
  minutosRecentes: number
  kmRecentes: number
  velocidadeRecente: number
  porSemana: number
}

const SESSOES_RECENTES = 8

// Só conta sessões com tempo e distância: sem os dois não há velocidade.
export function analisarHistorico(dias: DiaDatado[], hoje: string): Historico | null {
  const validas = dias
    .filter((d) => d.data <= hoje && num(d.dados.treadmillTime) > 0 && num(d.dados.treadmillDistance) > 0)
    .sort((a, b) => a.data.localeCompare(b.data))
  if (!validas.length) return null
  const somar = (lista: DiaDatado[], campo: string) => lista.reduce((t, d) => t + num(d.dados[campo]), 0)
  const recentes = validas.slice(-SESSOES_RECENTES)
  const kmTotal = somar(validas, 'treadmillDistance')
  const minutosTotal = somar(validas, 'treadmillTime')
  const kmR = somar(recentes, 'treadmillDistance')
  const minR = somar(recentes, 'treadmillTime')
  const limite = somarDias(hoje, -28)
  return {
    sessoes: validas.length,
    kmTotal,
    minutosTotal,
    velocidadeMedia: velocidade(minutosTotal, kmTotal),
    minutosRecentes: minR / recentes.length,
    kmRecentes: kmR / recentes.length,
    velocidadeRecente: velocidade(minR, kmR),
    porSemana: Math.round(validas.filter((d) => d.data > limite).length / 4),
  }
}

const PADROES: Record<number, number[]> = { 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] }

// Dias da semana: 0 = domingo, 6 = sábado
const diaDaSemana = (data: string) => {
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d).getDay()
}

type Armazem = { getItem(k: string): string | null; setItem(k: string, v: string): void }
const chavePausas = (uid: string) => `dv2:${uid}:dias-pausa`

export function lerDiasPausa(s: Armazem, uid: string): number[] {
  try {
    const v = JSON.parse(s.getItem(chavePausas(uid)) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6) : []
  } catch {
    return []
  }
}

export function guardarDiasPausa(s: Armazem, uid: string, dias: number[]): void {
  try { s.setItem(chavePausas(uid), JSON.stringify(dias)) } catch { /* fica só nesta sessão */ }
}

// Sete dias: mantém a velocidade real das últimas sessões e acrescenta 1 minuto por sessão.
// Com dias de pausa escolhidos, treina em todos os outros; sem escolha, segue o ritmo do histórico.
export function gerarPlano(h: Historico, dias: DiaDatado[], hoje: string, diasPausa: number[] = []): string {
  const deHoje = dias.find((d) => d.data === hoje)?.dados
  const inicio = treinou(deHoje) ? somarDias(hoje, 1) : hoje
  const padrao = PADROES[Math.min(6, Math.max(3, h.porSemana))]
  const base = Math.round(h.minutosRecentes)
  let sessao = 0
  const linhas: string[] = []
  for (let i = 0; i < 7; i += 1) {
    const data = somarDias(inicio, i)
    const pausa = diasPausa.length ? diasPausa.includes(diaDaSemana(data)) : !padrao.includes(i)
    if (pausa) {
      linhas.push(`${data}: Descanso`)
      continue
    }
    const minutos = base + sessao
    const km = (h.velocidadeRecente * minutos) / 60
    linhas.push(`${data}: ${km.toFixed(2).replace('.', ',')} km, ${minutos} min, ${h.velocidadeRecente.toFixed(1).replace('.', ',')} km/h`)
    sessao += 1
  }
  return linhas.join('\n')
}

export function hojeLocal(): string {
  return dataLocal(new Date())
}

// Durante o treino bebe-se meio litro: 2,5 copos de 20 cl, como o botão «Treino» do alerta.
export const COPOS_DO_TREINO = 2.5

// Grava o dia e, quando o treino aparece (ou é apagado), soma (ou tira) a água bebida no treino.
// Editar um treino que já existia não mexe na água.
export function gravarDia(store: Pick<DayStore, 'getDay' | 'update' | 'add'>, data: string, patch: DayData): void {
  const antes = store.getDay(data)
  const tinha = treinou(antes)
  const tem = treinou({ ...antes, ...patch })
  store.update(data, patch)
  if (tem !== tinha) store.add(data, 'waterCount', tem ? COPOS_DO_TREINO : -COPOS_DO_TREINO)
}
