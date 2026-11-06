// Certificados de Aforro, Série F (Portaria n.º 149-A/2023; fichas de produto dos CTT, abril 2026, e do BiG, junho 2026).
// - Taxa de cada trimestre: taxa base no início do trimestre + prémio de permanência. A taxa base anda entre 0 % e 2,5 %.
// - Juros trimestrais, capitalizados já sem os 28 % de IRS. Sem comissões. Prazo de 15 anos.
// - Resgate a partir do primeiro vencimento; perde-se o juro do trimestre em curso. O capital tem garantia.
// - Mínimo de 100 unidades na conta e de 10 em cada subscrição; máximo de 250 000 na Série F. 1 unidade = 1 €.

export const TAXA_BASE_MAX = 2.5
export const IRS = 0.28
export const PRAZO_ANOS = 15
export const MINIMO_CONTA = 10000
export const MINIMO_SUBSCRICAO = 1000
export const MAXIMO_SERIE_F = 25000000

export type Subscricao = { id: string; data: string; valor: number }
export type Certificados = { taxaBase: number; subscricoes: Subscricao[]; reforcoMensal: number; anos: number }

export const CERTIFICADOS_VAZIO: Certificados = { taxaBase: TAXA_BASE_MAX, subscricoes: [], reforcoMensal: 0, anos: 10 }

export const limitarTaxaBase = (t: number) => Math.min(TAXA_BASE_MAX, Math.max(0, t))

// ano: 1.º ano = 1. Depois do 15.º ano já não há juros.
export function premioDoAno(ano: number): number {
  if (ano <= 1) return 0
  if (ano <= 5) return 0.25
  if (ano <= 9) return 0.5
  if (ano <= 11) return 1
  if (ano <= 13) return 1.5
  return 1.75
}

function somarMeses(data: string, meses: number): string {
  const [a, m, d] = data.split('-').map(Number)
  const alvo = new Date(a, m - 1 + meses, 1)
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
  // se o dia não existir no mês, o vencimento passa para o dia 1 do mês seguinte
  const fim = d > ultimo ? new Date(alvo.getFullYear(), alvo.getMonth() + 1, 1) : new Date(alvo.getFullYear(), alvo.getMonth(), d)
  return `${fim.getFullYear()}-${String(fim.getMonth() + 1).padStart(2, '0')}-${String(fim.getDate()).padStart(2, '0')}`
}

// Quantos vencimentos já passaram. Sem criar datas, porque isto corre centenas de milhares de vezes nas estimativas.
function trimestresCompletos(inicio: string, data: string): number {
  const ai = Number(inicio.slice(0, 4)); const mi = Number(inicio.slice(5, 7)); const di = Number(inicio.slice(8, 10))
  const ad = Number(data.slice(0, 4)); const md = Number(data.slice(5, 7)); const dd = Number(data.slice(8, 10))
  // antes do dia do mês, o mês em curso não conta; se esse dia não existir no mês, o vencimento cai no dia 1 do seguinte, e a conta dá o mesmo
  const meses = (ad - ai) * 12 + md - mi - (dd < di ? 1 : 0)
  return Math.min(PRAZO_ANOS * 4, Math.max(0, Math.floor(meses / 3)))
}

// Só contam os trimestres completos, que é também o que se recebe num resgate nessa data
export function valorEm(s: Pick<Subscricao, 'data' | 'valor'>, data: string, taxaBase: number): number {
  if (data < s.data) return 0
  const base = limitarTaxaBase(taxaBase)
  const completos = trimestresCompletos(s.data, data)
  let valor = s.valor
  for (let t = 1; t <= completos; t += 1) {
    const ano = Math.floor((t - 1) / 4) + 1
    const bruto = (valor * (base + premioDoAno(ano))) / 100 / 4
    valor += Math.round(bruto * (1 - IRS))
  }
  return valor
}

// O próximo juro e o ano em que estará; null se a subscrição já terminou
export function proximoVencimento(s: Pick<Subscricao, 'data'>, hoje: string): { data: string; ano: number } | null {
  for (let t = 1; t <= PRAZO_ANOS * 4; t += 1) {
    const d = somarMeses(s.data, t * 3)
    if (d > hoje) return { data: d, ano: Math.floor((t - 1) / 4) + 1 }
  }
  return null
}

export const valorTotal = (subs: Subscricao[], data: string, taxaBase: number) => subs.reduce((s, x) => s + valorEm(x, data, taxaBase), 0)
export const capitalEm = (subs: Pick<Subscricao, 'data' | 'valor'>[], data: string) => subs.filter((s) => s.data <= data).reduce((t, s) => t + s.valor, 0)

// Reforços futuros: um por mês, a partir do mês seguinte, sempre no dia 1
export function reforcos(hoje: string, centimos: number, meses: number): Subscricao[] {
  if (centimos <= 0) return []
  const inicio = `${hoje.slice(0, 7)}-01`
  return Array.from({ length: meses }, (_, i) => ({ id: `r${i}`, data: somarMeses(inicio, i + 1), valor: centimos }))
}

export type LinhaProjecao = { ano: number; data: string; capital: number; valor: number; juros: number }

export function projetar(c: Pick<Certificados, 'subscricoes' | 'reforcoMensal' | 'anos' | 'taxaBase'>, hoje: string): LinhaProjecao[] {
  const futuras = reforcos(hoje, c.reforcoMensal, c.anos * 12)
  const todas = [...c.subscricoes, ...futuras]
  return Array.from({ length: c.anos + 1 }, (_, ano) => {
    const data = somarMeses(hoje, ano * 12)
    const capital = capitalEm(todas, data)
    const valor = valorTotal(todas, data, c.taxaBase)
    return { ano, data, capital, valor, juros: valor - capital }
  })
}

// Primeiro mês em que o valor, com juros, chega ao alvo. null: não chega em 40 anos.
export function dataParaAlvo(inicial: number, reforcoMensal: number, alvo: number, taxaBase: number, hoje: string): string | null {
  if (inicial >= alvo) return hoje
  if (reforcoMensal <= 0 && inicial <= 0) return null
  const inicio = inicial > 0 ? [{ data: hoje, valor: inicial }] : []
  const futuras = reforcos(hoje, reforcoMensal, 480)
  const dataDoMes = (mes: number) => somarMeses(`${hoje.slice(0, 7)}-01`, mes)
  const totalNoMes = (mes: number) => {
    const data = dataDoMes(mes)
    return [...inicio, ...futuras.slice(0, mes)].reduce((t, x) => t + valorEm(x, data, taxaBase), 0)
  }
  if (totalNoMes(480) < alvo) return null
  // o valor nunca desce, por isso basta procurar por metades
  let baixo = 1
  let alto = 480
  while (baixo < alto) {
    const meio = Math.floor((baixo + alto) / 2)
    if (totalNoMes(meio) >= alvo) alto = meio
    else baixo = meio + 1
  }
  return dataDoMes(baixo)
}

export function avisosConta(subs: Subscricao[], hoje: string): string[] {
  const avisos: string[] = []
  const capital = capitalEm(subs, hoje)
  if (subs.length && capital < MINIMO_CONTA) avisos.push('A conta tem de manter pelo menos 100 unidades (100 €) em Série F.')
  if (subs.some((s) => s.valor < MINIMO_SUBSCRICAO)) avisos.push('Cada subscrição tem de ter pelo menos 10 unidades (10 €).')
  if (capital > MAXIMO_SERIE_F) avisos.push('O máximo por conta são 250 000 unidades em Série F.')
  return avisos
}

export function normalizarCertificados(v: unknown): Certificados | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Partial<Certificados>
  const n = (x: unknown, pad: number) => (Number.isFinite(Number(x)) && x !== null && x !== undefined ? Number(x) : pad)
  return {
    taxaBase: limitarTaxaBase(n(o.taxaBase, TAXA_BASE_MAX)),
    reforcoMensal: Math.max(0, n(o.reforcoMensal, 0)),
    anos: Math.min(40, Math.max(1, Math.round(n(o.anos, 10)))),
    subscricoes: (Array.isArray(o.subscricoes) ? o.subscricoes : [])
      .filter((s) => s && typeof s.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String(s.data)) && Number(s.valor) > 0)
      .map((s) => ({ id: s.id, data: s.data, valor: Number(s.valor) })),
  }
}

// ── Estimativa dos investimentos ──

export type Estimativa = { reforcoMensal: number; anos: number; retornos: number[] }
export const ESTIMATIVA_INICIAL: Estimativa = { reforcoMensal: 20000, anos: 10, retornos: [3, 6, 9] }
export const IMPOSTO_MAIS_VALIAS = 0.28

export function normalizarEstimativa(v: unknown): Estimativa | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Partial<Estimativa>
  const retornos = Array.isArray(o.retornos) && o.retornos.length === 3 && o.retornos.every((r) => Number.isFinite(Number(r))) ? o.retornos.map(Number) : ESTIMATIVA_INICIAL.retornos
  return { reforcoMensal: Math.max(0, Number(o.reforcoMensal) || 0), anos: Math.min(40, Math.max(1, Math.round(Number(o.anos) || 10))), retornos }
}

export type LinhaEstimativa = { ano: number; investido: number; valores: number[] }

// Mês a mês: rende e depois entra o reforço. Um retorno constante é uma simplificação.
export function estimarCarteira(inicial: number, e: Estimativa): LinhaEstimativa[] {
  const atuais = e.retornos.map(() => inicial)
  const linhas: LinhaEstimativa[] = [{ ano: 0, investido: inicial, valores: [...atuais] }]
  for (let mes = 1; mes <= e.anos * 12; mes += 1) {
    e.retornos.forEach((r, i) => {
      atuais[i] = atuais[i] * Math.pow(1 + r / 100, 1 / 12) + e.reforcoMensal
    })
    if (mes % 12 === 0) linhas.push({ ano: mes / 12, investido: inicial + e.reforcoMensal * mes, valores: atuais.map(Math.round) })
  }
  return linhas
}

export const depoisDeImposto = (valor: number, investido: number) => valor - Math.max(0, Math.round((valor - investido) * IMPOSTO_MAIS_VALIAS))
