import { chavePrincipal, mesesComDados, NEUTRAS, SEM_CATEGORIA, type EstadoFinancas, type Movimento } from './movimentos'

// Tudo calculado pela app, sem IA. Fica no computador, como o resto dos movimentos.

// Dinheiro que muda de sítio: não é razão para avisar nem é uma subscrição.
const NAO_AVISAR = new Set(['Stocks', 'Certificados de Aforro'])

const MESES_REFERENCIA = 3

export type Alerta = { categoria: string; gasto: number; media: number; tipo: 'acima' | 'perto' }
export type Analise = {
  mes: string
  ateDia: number
  diasNoMes: number
  completo: boolean
  gasto: number
  previsao: number | null
  mediaAnterior: number | null
  alertas: Alerta[]
}
export type Recorrente = { chave: string; nome: string; valor: number; anterior: number; subiu: boolean; dia: number; proxima: string; meses: number }

const conta = (m: Movimento) => m.centimos < 0 && !(NEUTRAS as readonly (string | null)[]).includes(m.categoria)
const diaDe = (m: Movimento) => Number(m.data.slice(8, 10))
const somar = (l: Movimento[]) => l.reduce((s, m) => s + Math.abs(m.centimos), 0)
const diasDoMes = (mes: string) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate()
const mediaDe = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length

// Quanto de um total costuma estar gasto até certo dia. É isto que evita que a renda,
// paga no dia 1, faça parecer que o mês vai custar dez vezes mais.
function parteAteAoDia(meses: Movimento[][], dia: number): number | null {
  const partes = meses.filter((l) => l.length).map((l) => somar(l.filter((m) => diaDe(m) <= dia)) / somar(l))
  return partes.length ? mediaDe(partes) : null
}

// O mês em análise é o último com despesas. O extrato pode não chegar ao fim do mês,
// por isso conta só até ao último movimento conhecido.
export function analisarGastos(estado: EstadoFinancas, hoje: string): Analise | null {
  const despesas = estado.movimentos.filter(conta)
  const meses = mesesComDados({ ...estado, movimentos: despesas })
  const mes = meses[meses.length - 1]
  if (!mes) return null
  const doMes = (m: string) => despesas.filter((x) => x.data.startsWith(m))
  const atuais = doMes(mes)
  const diasNoMes = diasDoMes(mes)
  const ultimoMovimento = Math.max(...atuais.map(diaDe))
  const completo = mes < hoje.slice(0, 7) || ultimoMovimento >= diasNoMes
  const ateDia = completo ? diasNoMes : ultimoMovimento
  const anteriores = meses.slice(0, -1).slice(-MESES_REFERENCIA).map(doMes)
  const gasto = somar(atuais)

  // O que já se gastou mais o que costuma faltar gastar a partir deste dia. Assim, um gasto
  // fora do normal conta uma vez, em vez de fazer parecer que o resto do mês também sobe.
  let previsao: number | null = gasto
  if (!completo) {
    const parte = parteAteAoDia(anteriores, ateDia)
    if (parte !== null) previsao = Math.round(gasto + mediaDe(anteriores.map(somar)) * (1 - parte))
    else previsao = ateDia >= 5 ? Math.round((gasto / ateDia) * diasNoMes) : null
  }

  const alertas: Alerta[] = []
  if (anteriores.length >= 2) {
    const categoriaDe = (m: Movimento) => m.categoria ?? SEM_CATEGORIA
    for (const categoria of new Set(atuais.map(categoriaDe))) {
      if (NAO_AVISAR.has(categoria) || categoria === SEM_CATEGORIA) continue
      const anterioresCat = anteriores.map((l) => l.filter((m) => categoriaDe(m) === categoria))
      const media = mediaDe(anterioresCat.map(somar))
      const gastoCat = somar(atuais.filter((m) => categoriaDe(m) === categoria))
      if (media < 1000) continue
      if (gastoCat > media * 1.1) alertas.push({ categoria, gasto: gastoCat, media: Math.round(media), tipo: 'acima' })
      else if (!completo && gastoCat >= media * 0.85 && (parteAteAoDia(anterioresCat, ateDia) ?? 1) < 0.7) {
        alertas.push({ categoria, gasto: gastoCat, media: Math.round(media), tipo: 'perto' })
      }
    }
    alertas.sort((a, b) => (b.gasto - b.media) - (a.gasto - a.media))
  }

  return {
    mes, ateDia, diasNoMes, completo, gasto, previsao,
    mediaAnterior: anteriores.length ? Math.round(mediaDe(anteriores.map(somar))) : null,
    alertas: alertas.slice(0, 5),
  }
}

export function gastoEntre(estado: EstadoFinancas, de: string, ate: string): number | null {
  const lista = estado.movimentos.filter((m) => conta(m) && m.data >= de && m.data <= ate)
  // sem movimentos pode ser só o extrato ainda por importar: não se mostra zero
  return lista.length ? somar(lista) : null
}

function mediana(v: number[]): number {
  const o = [...v].sort((a, b) => a - b)
  return o[Math.floor(o.length / 2)]
}

function proximaData(ultima: string, dia: number, hoje = ''): string {
  const p = (n: number) => String(n).padStart(2, '0')
  // o mês a seguir ao último pagamento; se essa data já passou (o extrato ainda não tem o
  // pagamento deste mês), avança mês a mês até hoje ou depois
  for (let ano = Number(ultima.slice(0, 4)), mes = Number(ultima.slice(5, 7)), i = 0; i < 240; i++) {
    const seguinte = new Date(ano, mes, 1)
    const ultimoDia = new Date(seguinte.getFullYear(), seguinte.getMonth() + 1, 0).getDate()
    const data = `${seguinte.getFullYear()}-${p(seguinte.getMonth() + 1)}-${p(Math.min(dia, ultimoDia))}`
    if (data >= hoje) return data
    ano = seguinte.getFullYear()
    mes = seguinte.getMonth() + 1
  }
  return hoje
}

// Recorrente: o mesmo comerciante em pelo menos 3 meses, quase só uma vez por mês e com valor
// parecido. O supermercado fica de fora por aparecer várias vezes por mês e variar muito.
export function detetarRecorrentes(estado: EstadoFinancas, hoje = ''): Recorrente[] {
  const despesas = estado.movimentos.filter((m) => conta(m) && !NAO_AVISAR.has(m.categoria ?? ''))
  const meses = mesesComDados({ ...estado, movimentos: despesas })
  const recentes = new Set(meses.slice(-2))
  const grupos = new Map<string, Movimento[]>()
  for (const m of despesas) {
    const k = chavePrincipal(m.comerciante)
    if (k) grupos.set(k, [...(grupos.get(k) ?? []), m])
  }
  const fora: Recorrente[] = []
  for (const [chave, lista] of grupos) {
    const ordem = [...lista].sort((a, b) => a.data.localeCompare(b.data))
    const mesesDoGrupo = new Set(ordem.map((m) => m.data.slice(0, 7)))
    if (mesesDoGrupo.size < 3 || ordem.length / mesesDoGrupo.size > 1.34) continue
    const ultimo = ordem[ordem.length - 1]
    if (!recentes.has(ultimo.data.slice(0, 7))) continue
    const valores = ordem.map((m) => Math.abs(m.centimos))
    const meio = mediana(valores)
    if (valores.some((v) => Math.abs(v - meio) > meio * 0.35)) continue
    const valor = valores[valores.length - 1]
    const anterior = valores[valores.length - 2]
    const dia = mediana(ordem.map(diaDe))
    fora.push({ chave, nome: ultimo.comerciante, valor, anterior, subiu: valor - anterior >= 50, dia, proxima: proximaData(ultimo.data, dia, hoje), meses: mesesDoGrupo.size })
  }
  return fora.sort((a, b) => b.valor - a.valor)
}
