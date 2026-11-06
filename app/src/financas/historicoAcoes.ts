import type { Investimento } from './orcamento'

// Crescimento passado de cada ação, a partir da tabela mensal da Digrin (preços ajustados a divisões e dividendos).
// Lê-se no máximo uma vez por mês e guarda-se só o resumo. O passado não garante o futuro.

export type PontoMes = { mes: string; valor: number }
export type ResumoAcao = { desde: string; inicio: number | null; a10: number | null; a5: number | null; a1: number | null; cenario: number | null; suspeito: boolean; anosCenario: number }
export type HistoricoAcoes = { mes: string; porTicker: Record<string, ResumoAcao>; lidoEm: string }

const MESES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const LINHA = new RegExp(`(${MESES.join('|')}) (\\d{4}) [^\\d\\s]*([\\d,]+(?:\\.\\d+)?) [^\\d\\s]*[\\d,]+(?:\\.\\d+)?`, 'g')

export function lerHistoricoDaPagina(html: string): PontoMes[] {
  const texto = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const inicio = texto.indexOf('Adjusted price')
  if (inicio < 0) return []
  const porMes = new Map<string, number>()
  for (const m of texto.slice(inicio).matchAll(LINHA)) {
    const valor = Number(m[3].replace(/,/g, ''))
    const mes = `${m[2]}-${String(MESES.indexOf(m[1]) + 1).padStart(2, '0')}`
    if (valor > 0 && !porMes.has(mes)) porMes.set(mes, valor)
  }
  return [...porMes].map(([mes, valor]) => ({ mes, valor })).sort((a, b) => a.mes.localeCompare(b.mes))
}

const mesesEntre = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7))

export function crescimentoAnual(pontos: PontoMes[], anos: number | null): number | null {
  const fim = pontos[pontos.length - 1]
  if (!fim) return null
  const inicio = anos === null ? pontos[0] : pontos.find((p) => mesesEntre(p.mes, fim.mes) <= anos * 12)
  if (!inicio) return null
  const meses = mesesEntre(inicio.mes, fim.mes)
  // sem o período completo não há valor a N anos
  if (meses < 12 || (anos !== null && meses < anos * 12)) return null
  return (Math.pow(fim.valor / inicio.valor, 12 / meses) - 1) * 100
}

// Um salto destes num só mês costuma ser erro de ajuste a uma divisão, não uma subida real
const SALTO_SUSPEITO = 5
const ANOS_MINIMOS = 3

function temSalto(pontos: PontoMes[]) {
  return pontos.some((p, i) => {
    if (i === 0) return false
    const r = p.valor / pontos[i - 1].valor
    return r > SALTO_SUSPEITO || r < 1 / SALTO_SUSPEITO
  })
}

export function resumirAcao(pontos: PontoMes[]): ResumoAcao | null {
  if (pontos.length < 2) return null
  const fim = pontos[pontos.length - 1].mes
  const janela = pontos.filter((p) => mesesEntre(p.mes, fim) <= 120)
  const suspeito = temSalto(janela)
  const anosCenario = mesesEntre(janela[0].mes, fim) / 12
  const valido = !suspeito && anosCenario >= ANOS_MINIMOS
  return {
    desde: pontos[0].mes,
    // com saltos no histórico antigo, o valor desde o início não é de confiança
    inicio: temSalto(pontos) ? null : crescimentoAnual(pontos, null),
    a10: suspeito ? null : crescimentoAnual(pontos, 10),
    a5: temSalto(pontos.filter((p) => mesesEntre(p.mes, fim) <= 60)) ? null : crescimentoAnual(pontos, 5),
    a1: temSalto(pontos.filter((p) => mesesEntre(p.mes, fim) <= 12)) ? null : crescimentoAnual(pontos, 1),
    cenario: valido ? crescimentoAnual(janela, null) : null,
    suspeito,
    anosCenario,
  }
}

// A página da Digrin usa o ticker americano sem sufixo; na Europa, o da bolsa
export function simbolosDigrin(i: Pick<Investimento, 'ticker' | 'simbolo'>): string[] {
  const [t, bolsa] = (i.simbolo ?? i.ticker).toUpperCase().split(':')
  if (!t) return []
  if (bolsa === 'NASDAQ' || bolsa === 'NYSE' || bolsa === 'NYSEARCA' || bolsa === 'NYSEAMERICAN') return [t]
  return bolsa ? [`${t}.DE`, `${t}.AS`] : [t, `${t}.DE`]
}

export async function lerHistoricos(lista: Investimento[], ler: (simbolo: string) => Promise<string>): Promise<{ porTicker: Record<string, ResumoAcao>; falhas: string[] }> {
  const porTicker: Record<string, ResumoAcao> = {}
  const falhas: string[] = []
  for (const i of lista) {
    let resumo: ResumoAcao | null = null
    for (const s of simbolosDigrin(i)) {
      try {
        resumo = resumirAcao(lerHistoricoDaPagina(await ler(s)))
        if (resumo) break
      } catch { /* experimenta o símbolo seguinte */ }
    }
    if (resumo) porTicker[i.ticker] = resumo
    else falhas.push(i.ticker)
  }
  return { porTicker, falhas }
}

export type MediaCarteira = { pct: number; usadas: string[]; excluidas: string[]; cobertura: number }

// Média pesada pelo que cada ação vale hoje. Aproximação: as médias anuais não se somam exatamente.
export function mediaDaCarteira(linhas: { ticker: string; total: number; foraDaCarteira?: boolean }[], h: HistoricoAcoes | undefined): MediaCarteira | null {
  if (!h) return null
  const candidatas = linhas.filter((l) => l.ticker && !l.foraDaCarteira && l.total > 0)
  const usadas = candidatas.filter((l) => h.porTicker[l.ticker]?.cenario != null)
  const pesoUsadas = usadas.reduce((s, l) => s + l.total, 0)
  if (!pesoUsadas) return null
  const pesoTotal = candidatas.reduce((s, l) => s + l.total, 0)
  return {
    pct: usadas.reduce((s, l) => s + (l.total / pesoUsadas) * h.porTicker[l.ticker].cenario!, 0),
    usadas: usadas.map((l) => l.ticker),
    excluidas: candidatas.filter((l) => !usadas.includes(l)).map((l) => l.ticker),
    cobertura: (pesoUsadas / pesoTotal) * 100,
  }
}

export function normalizarHistorico(v: unknown): HistoricoAcoes | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Partial<HistoricoAcoes>
  if (typeof o.mes !== 'string' || !o.porTicker || typeof o.porTicker !== 'object') return undefined
  return { mes: o.mes, lidoEm: typeof o.lidoEm === 'string' ? o.lidoEm : o.mes, porTicker: o.porTicker }
}
