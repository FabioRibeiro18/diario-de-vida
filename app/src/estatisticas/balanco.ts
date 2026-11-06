import type { DayData } from '../dados/dayStore'
import { lerHumor } from '../dados/humor'
import { formatarNumero, paraNumero, type DiaDatado } from '../dados/pesoSono'
import { dataLocal, resumirDia, somarDias } from '../dados/resumoDia'
import { formatarHorasMin, media, METRICAS, serie, tendencia } from './estatisticas'

export type Balanco = {
  inicio: string
  fim: string
  sono: number | null
  sonoAnterior: number | null
  peso: number | null
  pesoDiferenca: number | null
  kcal: number | null
  sessoes: number
  sessoesAnterior: number
  km: number
  humor: number | null
  conclusoes: string[]
}

const valores = (dias: DayData[], f: (d: DayData) => number | null) => dias.map(f).filter((x): x is number => x !== null)

function janela(dias: DiaDatado[], fim: string): DayData[] {
  const inicio = somarDias(fim, -6)
  return dias.filter((d) => d.data >= inicio && d.data <= fim).map((d) => d.dados)
}

// Os totais e as conclusões são sempre calculados aqui, nunca pelo modelo de IA.
export function balancoDaSemana(dias: DiaDatado[], fim: string, metaKcal?: number | null): Balanco {
  const semana = janela(dias, fim)
  const anterior = janela(dias, somarDias(fim, -7))
  const sono = media(valores(semana, METRICAS.sono))
  const sonoAnterior = media(valores(anterior, METRICAS.sono))
  const t = tendencia(serie(dias, fim, 14, METRICAS.peso))
  const kcal = media(valores(semana, METRICAS.kcal))
  const treinos = (l: DayData[]) => l.filter((d) => (paraNumero(d.treadmillTime) ?? 0) > 0 || (paraNumero(d.treadmillDistance) ?? 0) > 0).length
  const sessoes = treinos(semana)
  const sessoesAnterior = treinos(anterior)
  const km = valores(semana, METRICAS.km).reduce((s, x) => s + x, 0)

  const conclusoes: string[] = []
  if (sono !== null && sonoAnterior !== null && Math.abs(sono - sonoAnterior) >= 0.5) {
    conclusoes.push(sono > sonoAnterior ? `Dormiste mais: ${formatarHorasMin(sono)} por noite, para ${formatarHorasMin(sonoAnterior)} na semana anterior.` : `Dormiste menos: ${formatarHorasMin(sono)} por noite, para ${formatarHorasMin(sonoAnterior)} na semana anterior.`)
  }
  if (t?.diferenca != null && Math.abs(t.diferenca) >= 0.2) {
    conclusoes.push(`O peso médio ${t.diferenca < 0 ? 'desceu' : 'subiu'} ${formatarNumero(Math.abs(t.diferenca))} kg.`)
  }
  if (sessoes !== sessoesAnterior) {
    conclusoes.push(`Fizeste ${sessoes} ${sessoes === 1 ? 'sessão' : 'sessões'} de passadeira, para ${sessoesAnterior} na semana anterior.`)
  }
  if (kcal !== null && metaKcal && Math.abs(kcal - metaKcal) >= 150) {
    conclusoes.push(`Ficaste em média ${formatarNumero(Math.round(Math.abs(kcal - metaKcal)))} kcal ${kcal > metaKcal ? 'acima' : 'abaixo'} da meta.`)
  }

  return {
    inicio: somarDias(fim, -6), fim, sono, sonoAnterior,
    peso: t?.media ?? null, pesoDiferenca: t?.diferenca ?? null,
    kcal, sessoes, sessoesAnterior, km,
    humor: media(valores(semana, lerHumor)),
    conclusoes: conclusoes.slice(0, 3),
  }
}

// Ao domingo, a partir das 18h, uma vez por domingo.
export function balancoDevido(agora: Date, ultimoAviso: string | null): boolean {
  return agora.getDay() === 0 && agora.getHours() >= 18 && ultimoAviso !== dataLocal(agora)
}

export function textoDoBalanco(b: Balanco): string {
  const partes = [
    b.sono !== null ? `sono médio ${b.sono.toFixed(1)} h` : '',
    b.peso !== null ? `peso médio ${b.peso.toFixed(1)} kg${b.pesoDiferenca !== null ? ` (diferença de ${b.pesoDiferenca.toFixed(1)} kg para a semana anterior)` : ''}` : '',
    b.kcal !== null ? `${Math.round(b.kcal)} kcal por dia` : '',
    `${b.sessoes} sessões de passadeira (${b.sessoesAnterior} na semana anterior), ${b.km.toFixed(1)} km`,
    b.humor !== null ? `humor médio ${b.humor.toFixed(1)} em 5` : '',
  ].filter(Boolean)
  return partes.join('; ')
}

// O que o chat fica a saber: hoje e a última semana. Não inclui dados do banco.
export function contextoDaSemana(dias: DiaDatado[], hoje: string, dadosHoje: DayData, extra: { metaKcal?: number | null; pesoObjetivo?: number | null; proximaSessao?: string | null } = {}): string {
  const r = resumirDia(dadosHoje)
  const hojeTexto = [`água ${r.copos}/${r.metaCopos} copos`, r.kcal > 0 ? `${r.kcal} kcal` : '', r.peso ? `peso ${r.peso} kg` : ''].filter(Boolean).join(', ')
  const b = balancoDaSemana(dias, hoje)
  const objetivos = [
    extra.metaKcal ? `meta de ${extra.metaKcal} kcal por dia` : '',
    extra.pesoObjetivo ? `peso objetivo ${extra.pesoObjetivo} kg` : '',
    extra.proximaSessao ? `próxima sessão de passadeira: ${extra.proximaSessao}` : '',
  ].filter(Boolean)
  return [
    'Contexto do utilizador (usa só se for relevante).',
    `Hoje: ${hojeTexto}.`,
    `Últimos 7 dias: ${textoDoBalanco(b)}.`,
    objetivos.length ? `Objetivos: ${objetivos.join('; ')}.` : '',
  ].filter(Boolean).join(' ')
}
