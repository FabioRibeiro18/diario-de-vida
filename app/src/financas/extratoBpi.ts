// Lê o extrato em PDF do BPI a partir do texto e da posição na página.
// As colunas têm de ser juntadas pela posição, porque o PDF as guarda em separado.
// Só devolve movimentos se os saldos baterem certo; caso contrário, não importa nada.

export type ItemTexto = { x: number; y: number; s: string }

export type MovimentoLido = {
  data: string
  descricao: string
  centimos: number
  saldoCentimos: number
}

export type ExtratoLido = {
  periodo: { de: string; ate: string }
  saldoInicialCentimos: number
  saldoFinalCentimos: number
  movimentos: MovimentoLido[]
}

export class ExtratoInvalido extends Error {}

const TOLERANCIA_Y = 2
const COL_DATA_VALOR = { min: 76, max: 95 }
const COL_DESCRICAO = { min: 100, max: 420 }
const COL_VALOR = { min: 470, max: 535 }
const COL_SALDO = { min: 536, max: 600 }
const RE_DIA_MES = /^\d{2}\/\d{2}$/
const RE_VALOR = /^-?\d[\d\s]*,\d{2}$/

function dentro(x: number, c: { min: number; max: number }) {
  return x >= c.min && x <= c.max
}

export function paraCentimos(t: string): number {
  const negativo = t.trim().startsWith('-')
  const [inteiros, decimais] = t.replace(/[-\s]/g, '').split(',')
  const valor = Number(inteiros) * 100 + Number(decimais)
  return negativo ? -valor : valor
}

function agruparLinhas(itens: ItemTexto[]): ItemTexto[][] {
  const ordenados = [...itens].sort((a, b) => b.y - a.y || a.x - b.x)
  const linhas: ItemTexto[][] = []
  for (const item of ordenados) {
    const atual = linhas[linhas.length - 1]
    if (atual && Math.abs(atual[0].y - item.y) <= TOLERANCIA_Y) atual.push(item)
    else linhas.push([item])
  }
  return linhas.map((l) => l.sort((a, b) => a.x - b.x))
}

function lerPeriodo(paginas: ItemTexto[][]): { de: string; ate: string } {
  const texto = paginas.flat().map((i) => i.s).join(' ')
  const m = /De\s+(\d{2})\/(\d{2})\/(\d{4})\s+a\s+(\d{2})\/(\d{2})\/(\d{4})/.exec(texto)
  if (!m) throw new ExtratoInvalido('Não encontrei o período do extrato. Confirma que é um extrato do BPI.')
  return { de: `${m[3]}-${m[2]}-${m[1]}`, ate: `${m[6]}-${m[5]}-${m[4]}` }
}

// As linhas só trazem dia e mês; o ano vem do período, mesmo de dezembro para janeiro.
export function dataCompleta(diaMes: string, periodo: { de: string; ate: string }): string {
  const [dia, mes] = diaMes.split('/')
  const anoIni = periodo.de.slice(0, 4)
  const anoFim = periodo.ate.slice(0, 4)
  if (anoIni === anoFim) return `${anoIni}-${mes}-${dia}`
  return `${mes >= periodo.de.slice(5, 7) ? anoIni : anoFim}-${mes}-${dia}`
}

export function lerExtratoBpi(paginas: ItemTexto[][]): ExtratoLido {
  const periodo = lerPeriodo(paginas)
  const movimentos: MovimentoLido[] = []
  let saldoInicial: number | null = null
  let saldo: number | null = null

  for (const pagina of paginas) {
    for (const linha of agruparLinhas(pagina)) {
      const descricao = linha.filter((i) => dentro(i.x, COL_DESCRICAO)).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim()
      const textoSaldo = linha.find((i) => dentro(i.x, COL_SALDO) && RE_VALOR.test(i.s))?.s

      if (saldoInicial === null && /SALDO ANTERIOR/i.test(descricao) && textoSaldo) {
        saldoInicial = paraCentimos(textoSaldo)
        saldo = saldoInicial
        continue
      }

      const diaMes = linha.find((i) => dentro(i.x, COL_DATA_VALOR) && RE_DIA_MES.test(i.s))?.s
      const textoValor = linha.find((i) => dentro(i.x, COL_VALOR) && RE_VALOR.test(i.s))?.s
      if (!diaMes || !textoValor || !textoSaldo || !descricao) continue
      if (saldo === null) throw new ExtratoInvalido('Encontrei movimentos antes do saldo anterior. O formato do extrato pode ter mudado.')

      const centimos = paraCentimos(textoValor)
      const saldoLinha = paraCentimos(textoSaldo)
      if (saldo + centimos !== saldoLinha) {
        throw new ExtratoInvalido(`Os saldos não batem certo no movimento ${movimentos.length + 1}. Nada foi importado.`)
      }
      saldo = saldoLinha
      movimentos.push({ data: dataCompleta(diaMes, periodo), descricao, centimos, saldoCentimos: saldoLinha })
    }
  }

  if (saldoInicial === null || saldo === null) throw new ExtratoInvalido('Não encontrei o saldo anterior. Confirma que é um extrato do BPI.')
  if (!movimentos.length) throw new ExtratoInvalido('Não encontrei movimentos neste extrato.')
  return { periodo, saldoInicialCentimos: saldoInicial, saldoFinalCentimos: saldo, movimentos }
}

// «05/11 COMPRA 1234567/01 CONTINENTE LISBOA» passa a «CONTINENTE LISBOA».
export function nomeComerciante(descricao: string): string {
  return descricao
    .replace(/^\d{2}\/\d{2}\s+/, '')
    .replace(/^COMPRA\s+(\d+\/\d+\s+)?/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}
