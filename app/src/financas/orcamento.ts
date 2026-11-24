import { unzipSync } from 'fflate'
import { normalizarCertificados, normalizarEstimativa, valorTotal, type Certificados, type Estimativa } from './certificados'
import { normalizarHistorico, type HistoricoAcoes } from './historicoAcoes'
import { mesesComDados, resumirMes, type EstadoFinancas } from './movimentos'

// A lógica do ficheiro Budget: o que sobra do mês vai, em parte, para a poupança,
// e a poupança reparte-se pelos objetivos em percentagem. Valores em cêntimos.

// `meses` e `compras` guardam o que veio da folha, mês a mês
// Com linhas, o valor do objetivo é sempre a soma delas
export type LinhaValor = { id: string; nome: string; valor: number }
export type Objetivo = { id: string; nome: string; alvo: number; pct: number; inicial: number; meses?: Record<string, number>; pctMeses?: Record<string, number>; prazo?: string; inicio?: string; parcelas?: LinhaValor[] }
export type Compra = { mes: string; qtd: number; valor: number }
export type MesFolha = { mes: string; entradas: number; despesas: number; poupanca: number }
// O preço guarda-se em euros; isto guarda a cotação de onde veio
export type PrecoOrigem = { valor: number; moeda: 'EUR' | 'USD'; cambio?: number }
export type Investimento = { id: string; nome: string; ticker: string; pctObjetivo: number; qtd: number; preco: number; precoData: string; compras?: Compra[]; foraDaCarteira?: boolean; simbolo?: string; cotacaoEm?: string; precoOrigem?: PrecoOrigem; precoMedio?: number }
export type PontoCarteira = { data: string; total: number; carteira: number }
export type Pagamento = { valor: number; data: string }
// Sem `sentido`, é dinheiro a receber: foi assim que as cobranças vieram da folha
export type Cobranca = { id: string; nome: string; valor: number; pagamentos: Pagamento[]; sentido?: 'devo'; prazo?: string; notas?: string }
export type Desejo = { id: string; quem: string; oque: string; site: string; qtd: number; valor: number; prioridade: string }

export type Orcamento = {
  pctPoupanca: number
  diaInicio?: number
  historico: MesFolha[]
  objetivos: Objetivo[]
  investimentos: Investimento[]
  historicoCarteira?: PontoCarteira[]
  certificados?: Certificados
  estimativa?: Estimativa
  historicoAcoes?: HistoricoAcoes
  cobrancas: Cobranca[]
  desejos: Desejo[]
}

export const ORCAMENTO_VAZIO: Orcamento = { pctPoupanca: 80, historico: [], objetivos: [], investimentos: [], cobrancas: [], desejos: [] }

function numero(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function lista<T>(v: unknown, f: (x: Record<string, unknown>) => T): T[] {
  return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').map(f) : []
}

export function normalizarOrcamento(v: unknown): Orcamento | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  return {
    pctPoupanca: o.pctPoupanca === undefined ? 80 : numero(o.pctPoupanca),
    ...(o.diaInicio !== undefined ? { diaInicio: numero(o.diaInicio) } : {}),
    historico: lista(o.historico, (x) => ({ mes: texto(x.mes), entradas: numero(x.entradas), despesas: numero(x.despesas), poupanca: numero(x.poupanca) })),
    ...(normalizarCertificados(o.certificados) ? { certificados: normalizarCertificados(o.certificados) } : {}),
    ...(normalizarHistorico(o.historicoAcoes) ? { historicoAcoes: normalizarHistorico(o.historicoAcoes) } : {}),
    ...(normalizarEstimativa(o.estimativa) ? { estimativa: normalizarEstimativa(o.estimativa) } : {}),
    ...(Array.isArray(o.historicoCarteira) ? { historicoCarteira: lista(o.historicoCarteira, (x) => ({ data: texto(x.data), total: numero(x.total), carteira: numero(x.carteira) })) } : {}),
    objetivos: lista(o.objetivos, (x) => ({ id: texto(x.id), nome: texto(x.nome), alvo: numero(x.alvo), pct: numero(x.pct), inicial: numero(x.inicial), ...(/^\d{4}-\d{2}$/.test(texto(x.prazo)) ? { prazo: texto(x.prazo) } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(texto(x.inicio)) ? { inicio: texto(x.inicio) } : {}), ...(x.meses && typeof x.meses === 'object' ? { meses: x.meses as Record<string, number> } : {}), ...(x.pctMeses && typeof x.pctMeses === 'object' ? { pctMeses: x.pctMeses as Record<string, number> } : {}), ...(Array.isArray(x.parcelas) && x.parcelas.length ? { parcelas: lista(x.parcelas, (p) => ({ id: texto(p.id), nome: texto(p.nome), valor: numero(p.valor) })) } : {}) })),
    investimentos: lista(o.investimentos, (x) => ({ id: texto(x.id), nome: texto(x.nome), ticker: texto(x.ticker), pctObjetivo: numero(x.pctObjetivo), qtd: numero(x.qtd), preco: numero(x.preco), precoData: texto(x.precoData), ...(x.foraDaCarteira === true ? { foraDaCarteira: true } : {}), ...(numero(x.precoMedio) > 0 ? { precoMedio: numero(x.precoMedio) } : {}), ...(x.simbolo ? { simbolo: texto(x.simbolo) } : {}), ...(x.cotacaoEm ? { cotacaoEm: texto(x.cotacaoEm) } : {}), ...(x.precoOrigem && typeof x.precoOrigem === 'object' ? { precoOrigem: x.precoOrigem as PrecoOrigem } : {}), ...(Array.isArray(x.compras) ? { compras: lista(x.compras, (c) => ({ mes: texto(c.mes), qtd: numero(c.qtd), valor: numero(c.valor) })) } : {}) })),
    cobrancas: lista(o.cobrancas, (x) => ({ id: texto(x.id), nome: texto(x.nome), valor: numero(x.valor), pagamentos: lista(x.pagamentos, (p) => ({ valor: numero(p.valor), data: texto(p.data) })), ...(x.sentido === 'devo' ? { sentido: 'devo' as const } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(texto(x.prazo)) ? { prazo: texto(x.prazo) } : {}), ...(texto(x.notas) ? { notas: texto(x.notas) } : {}) })),
    desejos: lista(o.desejos, (x) => ({ id: texto(x.id), quem: texto(x.quem), oque: texto(x.oque), site: texto(x.site), qtd: numero(x.qtd), valor: numero(x.valor), prioridade: texto(x.prioridade) })),
  }
}

// ── Cálculos ──

export type MesOrcamento = { mes: string; entradas: number; despesas: number; diferenca: number; poupanca: number; origem?: 'folha' | 'extrato' }

// Tal como na folha, arredonda para o euro em direção a zero. Um mês negativo reduz a poupança.
export function poupancaDoMes(entradas: number, despesas: number, pct: number): number {
  return Math.trunc(((entradas - despesas) / 100) * (pct / 100)) * 100
}

// A folha tem o rendimento dos dois; o extrato só tem a conta dele. Num mês com os dois, vale a folha.
export function evolucao(estado: EstadoFinancas, orc: Orcamento): MesOrcamento[] {
  const daFolha: MesOrcamento[] = orc.historico.map((m) => ({ ...m, diferenca: m.entradas - m.despesas, origem: 'folha' }))
  const naFolha = new Set(orc.historico.map((m) => m.mes))
  const doExtrato: MesOrcamento[] = mesesComDados(estado).filter((mes) => !naFolha.has(mes)).map((mes) => {
    const r = resumirMes(estado, mes)
    const entradas = r.entradas.total
    const despesas = r.despesas.total
    return { mes, entradas, despesas, diferenca: entradas - despesas, poupanca: poupancaDoMes(entradas, despesas, orc.pctPoupanca), origem: 'extrato' }
  })
  return [...daFolha, ...doExtrato].sort((x, y) => x.mes.localeCompare(y.mes))
}

// noMes só conta o que foi posto de lado (folha ou escrito à mão); sugestao é a parte da poupança por confirmar.
export type LinhaObjetivo = { mes: string; noMes: number; acumulado: number; falta: number; pct: number; confirmado: boolean; sugestao: number }
export type EstadoObjetivo = Objetivo & { guardado: number; falta: number; progresso: number; porMes: number; mesesEmFalta: number | null; previsao: string | null; linhas: LinhaObjetivo[] }

function somarMeses(mes: string, n: number): string {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function alvoDe(o: Objetivo): number {
  return o.parcelas?.length ? o.parcelas.reduce((s, p) => s + p.valor, 0) : o.alvo
}

// Sem linhas, o último total fica como valor do objetivo, para continuar a poder editar-se.
export function comParcelas(o: Objetivo, parcelas: LinhaValor[]): Objetivo {
  const { parcelas: _antigas, ...resto } = o
  if (!parcelas.length) return resto
  return { ...resto, parcelas, alvo: parcelas.reduce((s, p) => s + p.valor, 0) }
}

// Ao detalhar um objetivo que já tinha valor, o que falta detalhar fica numa linha própria,
// para o total não cair de repente para o valor da primeira linha.
export function adicionarParcela(o: Objetivo, nome: string, valor: number, novoId: () => string): Objetivo {
  const nova = { id: novoId(), nome, valor }
  if (o.parcelas?.length) return comParcelas(o, [...o.parcelas, nova])
  return comParcelas(o, o.alvo > valor ? [nova, { id: novoId(), nome: 'Por detalhar', valor: o.alvo - valor }] : [nova])
}

// Importar o Budget substitui o que veio da folha, mas o que só existe na app não pode desaparecer:
// as linhas, a data de início e o prazo dos objetivos, os empréstimos criados aqui, os prazos e as notas.
export function manterDaApp(anterior: Orcamento, novo: Orcamento): Orcamento {
  const chave = (s: string) => s.trim().toLowerCase()
  const cobrancasAntes = new Map(anterior.cobrancas.map((c) => [chave(c.nome), c]))
  const nomesNovos = new Set(novo.cobrancas.map((c) => chave(c.nome)))
  return {
    ...novo,
    objetivos: novo.objetivos.map((o) => {
      const antes = anterior.objetivos.find((a) => chave(a.nome) === chave(o.nome))
      // a data de início e o prazo só existem na app: a folha de cálculo não os tem
      const comInicio = { ...o, ...(antes?.inicio ? { inicio: antes.inicio } : {}), ...(antes?.prazo ? { prazo: antes.prazo } : {}) }
      return antes?.parcelas?.length ? { ...comInicio, parcelas: antes.parcelas, alvo: alvoDe(antes) } : comInicio
    }),
    cobrancas: [
      ...novo.cobrancas.map((c) => {
        const antes = cobrancasAntes.get(chave(c.nome))
        return antes ? { ...c, ...(antes.sentido ? { sentido: antes.sentido } : {}), ...(antes.prazo ? { prazo: antes.prazo } : {}), ...(antes.notas ? { notas: antes.notas } : {}) } : c
      }),
      ...anterior.cobrancas.filter((c) => !nomesNovos.has(chave(c.nome))),
    ],
  }
}

export function estadoObjetivos(orc: Orcamento, meses: MesOrcamento[]): EstadoObjetivo[] {
  return orc.objetivos.map((o) => {
    const alvo = alvoDe(o)
    // Nada fica negativo, e nada entra sem confirmação: a percentagem só sugere quanto pôr de lado.
    let acumulado = Math.max(0, o.inicial)
    const linhas = meses.map((m) => {
      const antesDoInicio = !!o.inicio && m.mes < o.inicio.slice(0, 7)
      const confirmado = o.meses?.[m.mes] !== undefined
      const noMes = confirmado ? Math.max(0, o.meses![m.mes]) : 0
      const sugestao = confirmado || antesDoInicio ? 0 : Math.max(0, Math.trunc((m.poupanca / 100) * (o.pct / 100)) * 100)
      acumulado += noMes
      return { mes: m.mes, noMes, acumulado, falta: Math.max(0, alvo - acumulado), pct: m.origem === 'folha' ? o.pctMeses?.[m.mes] ?? o.pct : o.pct, confirmado, sugestao }
    })
    const ultimo = linhas[linhas.length - 1]
    const falta = Math.max(0, alvo - acumulado)
    // para a previsão vale o último mês posto de lado; sem nenhum, a sugestão do último mês
    const porMes = [...linhas].reverse().find((l) => l.confirmado && l.noMes > 0)?.noMes ?? ultimo?.sugestao ?? 0
    const mesesEmFalta = falta === 0 ? 0 : porMes > 0 ? Math.ceil(falta / porMes) : null
    return {
      ...o,
      alvo,
      guardado: acumulado,
      falta,
      progresso: alvo > 0 ? Math.max(0, Math.min(1, acumulado / alvo)) : 0,
      porMes,
      mesesEmFalta,
      previsao: ultimo && mesesEmFalta ? somarMeses(ultimo.mes, mesesEmFalta) : null,
      linhas,
    }
  })
}

// «Guardado até agora» escrito à mão: os meses que já passaram ficam fixos a zero e o valor vai todo para o inicial.
// Assim, mudar depois a data de início ou a percentagem não o torna negativo (antes guardava-se só a diferença).
export function fixarGuardado(o: EstadoObjetivo, valor: number): Pick<Objetivo, 'inicial' | 'meses'> {
  return { inicial: valor, meses: { ...o.meses, ...Object.fromEntries(o.linhas.map((l) => [l.mes, 0])) } }
}

// Quanto é preciso guardar por mês até ao prazo, a contar com o mês em curso
export function ritmoDoObjetivo(o: EstadoObjetivo, hoje: string): { porMes: number; meses: number; atrasado: boolean } | null {
  if (!o.prazo || o.falta === 0) return null
  const meses = (Number(o.prazo.slice(0, 4)) - Number(hoje.slice(0, 4))) * 12 + Number(o.prazo.slice(5, 7)) - Number(hoje.slice(5, 7)) + 1
  if (meses <= 0) return { porMes: o.falta, meses: 0, atrasado: true }
  const porMes = Math.ceil(o.falta / meses)
  return { porMes, meses, atrasado: o.porMes < porMes }
}

// Com subscrições, o valor dos certificados nos Investimentos passa a ser o calculado. Sem elas, fica o que lá está.
export function aplicarCertificados(orc: Orcamento, hoje: string): Orcamento {
  const subs = orc.certificados?.subscricoes
  if (!subs?.length) return orc
  const valor = valorTotal(subs, hoje, orc.certificados!.taxaBase)
  return { ...orc, investimentos: orc.investimentos.map((i) => (i.foraDaCarteira ? { ...i, qtd: 1, preco: valor, precoData: hoje } : i)) }
}

// Um ponto por dia: guarda o valor da carteira depois de ler as cotações
export function registarCarteira(orc0: Orcamento, hoje: string): Orcamento {
  const orc = aplicarCertificados(orc0, hoje)
  const { total, carteira } = estadoInvestimentos(orc)
  const anteriores = (orc.historicoCarteira ?? []).filter((p) => p.data !== hoje)
  return { ...orc, historicoCarteira: [...anteriores, { data: hoje, total, carteira }].sort((a, b) => a.data.localeCompare(b.data)).slice(-1500) }
}

export type EstadoInvestimento = Investimento & { total: number; pctAtual: number; desvio: number; ganho?: number; ganhoPct?: number }

// Como na folha: as percentagens contam só a carteira, e os Certificados de Aforro somam apenas ao total.
// O desvio é o que falta (ou sobra) para chegar à percentagem pretendida com o total da carteira.
export function estadoInvestimentos(orc: Orcamento): { linhas: EstadoInvestimento[]; total: number; carteira: number; ganho: number; ganhoPct: number; comMedia: number } {
  const totais = orc.investimentos.map((i) => Math.round(i.qtd * i.preco))
  const total = totais.reduce((s, v) => s + v, 0)
  const carteira = totais.reduce((s, v, n) => (orc.investimentos[n].foraDaCarteira ? s : s + v), 0)
  let ganho = 0
  let custoTotal = 0
  let comMedia = 0
  const linhas = orc.investimentos.map((i, n) => {
    // sem preço médio ou sem quantidade não há ganho a calcular
    const custo = i.precoMedio && i.qtd > 0 ? Math.round(i.qtd * i.precoMedio) : 0
    if (custo) {
      ganho += totais[n] - custo
      custoTotal += custo
      comMedia += 1
    }
    return {
      ...i,
      total: totais[n],
      pctAtual: !i.foraDaCarteira && carteira > 0 ? (totais[n] / carteira) * 100 : 0,
      desvio: i.foraDaCarteira ? 0 : Math.round((carteira * i.pctObjetivo) / 100) - totais[n],
      ...(custo ? { ganho: totais[n] - custo, ganhoPct: ((totais[n] - custo) / custo) * 100 } : {}),
    }
  })
  return { linhas, total, carteira, ganho, ganhoPct: custoTotal ? (ganho / custoTotal) * 100 : 0, comMedia }
}

export function investidoPorMes(orc: Orcamento): { mes: string; valor: number }[] {
  const porMes = new Map<string, number>()
  for (const i of orc.investimentos) for (const c of i.compras ?? []) porMes.set(c.mes, (porMes.get(c.mes) ?? 0) + c.valor)
  return [...porMes.entries()].map(([mes, valor]) => ({ mes, valor })).sort((a, b) => a.mes.localeCompare(b.mes))
}

// Aritmética com as percentagens escritas por ti: não é uma recomendação de compra.
export function repartir(orc: Orcamento, valor: number): { id: string; nome: string; valor: number; qtd: number }[] {
  const soma = orc.investimentos.reduce((s, i) => s + i.pctObjetivo, 0)
  if (soma <= 0 || valor <= 0) return []
  return orc.investimentos.filter((i) => i.pctObjetivo > 0).map((i) => {
    const parte = Math.round((valor * i.pctObjetivo) / soma)
    return { id: i.id, nome: i.nome, valor: parte, qtd: i.preco > 0 ? parte / i.preco : 0 }
  })
}

export function faltaCobrar(c: Cobranca): number {
  return c.valor - c.pagamentos.reduce((s, p) => s + p.valor, 0)
}

export function totalDesejos(desejos: Desejo[]): number {
  return desejos.reduce((s, d) => s + d.qtd * d.valor, 0)
}

export type Totais = { entradas: number; despesas: number; poupanca: number; investido: number }

export function totaisGerais(orc: Orcamento, meses: MesOrcamento[]): Totais {
  return {
    entradas: meses.reduce((s, m) => s + m.entradas, 0),
    despesas: meses.reduce((s, m) => s + m.despesas, 0),
    poupanca: estadoObjetivos(orc, meses).reduce((s, o) => s + o.guardado, 0),
    investido: estadoInvestimentos(orc).total,
  }
}

// ── Ler o ficheiro Budget (.xlsx) ──

type Celula = string | number
type Folha = Map<string, Celula>

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

function lerFolhas(bytes: Uint8Array): Map<string, Folha> {
  const zip = unzipSync(bytes)
  const xml = (nome: string) => {
    const f = zip[nome]
    return f ? new DOMParser().parseFromString(new TextDecoder().decode(f), 'application/xml') : null
  }
  const partilhadas = [...(xml('xl/sharedStrings.xml')?.getElementsByTagNameNS(MAIN, 'si') ?? [])]
    .map((si) => [...si.getElementsByTagNameNS(MAIN, 't')].map((t) => t.textContent ?? '').join(''))
  const livro = xml('xl/workbook.xml')
  const relacoes = xml('xl/_rels/workbook.xml.rels')
  if (!livro || !relacoes) throw new Error('Este ficheiro não é um livro do Excel.')
  const alvos = new Map([...relacoes.getElementsByTagName('Relationship')].map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']))
  const folhas = new Map<string, Folha>()
  for (const s of livro.getElementsByTagNameNS(MAIN, 'sheet')) {
    const alvo = (alvos.get(s.getAttributeNS(REL, 'id')) ?? '').replace(/^\//, '')
    const doc = xml(alvo.startsWith('xl/') ? alvo : `xl/${alvo}`)
    const folha: Folha = new Map()
    for (const c of doc?.getElementsByTagNameNS(MAIN, 'c') ?? []) {
      const v = c.getElementsByTagNameNS(MAIN, 'v')[0]?.textContent
      const inline = c.getElementsByTagNameNS(MAIN, 't')[0]?.textContent
      const tipo = c.getAttribute('t')
      if (tipo === 's' && v != null) folha.set(c.getAttribute('r') ?? '', partilhadas[Number(v)] ?? '')
      else if (tipo === 'str' || tipo === 'inlineStr') folha.set(c.getAttribute('r') ?? '', v ?? inline ?? '')
      else if (v != null && Number.isFinite(Number(v))) folha.set(c.getAttribute('r') ?? '', Number(v))
    }
    folhas.set(s.getAttribute('name') ?? '', folha)
  }
  return folhas
}

function coluna(numero0: number): string {
  let n = numero0
  let s = ''
  while (n > 0) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

// As colunas encontram-se pelo título, nunca por uma posição fixa.
function colunaDe(folha: Folha, titulo: RegExp, linha = 1): string | null {
  for (let i = 1; i <= 60; i += 1) {
    const v = folha.get(`${coluna(i)}${linha}`)
    if (typeof v === 'string' && titulo.test(v.trim())) return coluna(i)
  }
  return null
}

const num = (v: Celula | undefined) => (typeof v === 'number' ? v : 0)
const txt = (v: Celula | undefined) => (v === undefined ? '' : String(v).trim())
const centimos = (v: Celula | undefined) => Math.round(num(v) * 100)
// a folha guarda percentagens como 0,25; aceita também 25
const percentagem = (v: Celula | undefined) => {
  const n = num(v)
  return Math.round((Math.abs(n) <= 1 ? n * 100 : n) * 100) / 100
}

// O Excel guarda as datas como número de dias desde 30/12/1899.
function mesDaData(serie: number): string {
  return new Date(Date.UTC(1899, 11, 30) + serie * 86_400_000).toISOString().slice(0, 7)
}

const eData = (v: Celula | undefined): v is number => typeof v === 'number' && v > 40000 && v < 60000

export function importarBudget(bytes: Uint8Array, hoje: string, novoId: () => string): Orcamento {
  const folhas = lerFolhas(bytes)
  const orc: Orcamento = { ...ORCAMENTO_VAZIO, historico: [], objetivos: [], investimentos: [], cobrancas: [], desejos: [] }

  // Os meses e os totais vêm da folha de cálculos, a mesma que alimenta os objetivos.
  const calcs = folhas.get('Calcs')
  const linhaDe = (re: RegExp) => {
    for (let l = 1; l <= 20 && calcs; l += 1) if (re.test(txt(calcs.get(`A${l}`)))) return l
    return 0
  }
  const [lR, lD, lS] = [linhaDe(/^rendimentos/i), linhaDe(/^despesas/i), linhaDe(/^savings/i)]
  // As datas da folha de cálculos estão desatualizadas: cada coluna corresponde, por ordem, a um mês da folha Objetivos.
  const folhaObjetivos = folhas.get('Objetivos')
  const mesesObjetivos: string[] = []
  for (let c = 1; c <= 120 && folhaObjetivos; c += 1) {
    const titulo = folhaObjetivos.get(`${coluna(c)}1`)
    if (eData(titulo)) mesesObjetivos.push(mesDaData(titulo))
  }
  if (calcs && lR && lD && lS) {
    mesesObjetivos.forEach((mes, i) => {
      const c = coluna(i + 2)
      const entradas = centimos(calcs.get(`${c}${lR}`))
      // meses futuros têm despesas previstas, mas ainda sem rendimento
      if (entradas > 0) orc.historico.push({ mes, entradas, despesas: centimos(calcs.get(`${c}${lD}`)), poupanca: centimos(calcs.get(`${c}${lS}`)) })
    })
  }

  const existentes = folhas.get('Savings Existentes')
  const iniciais = new Map<string, number>()
  for (let l = 2; l <= 40 && existentes; l += 1) {
    const n = txt(existentes.get(`A${l}`))
    if (n) iniciais.set(n.toLowerCase(), centimos(existentes.get(`B${l}`)))
  }

  // A folha Savings é onde o Excel calcula o que falta: o valor a atingir vem de lá, pela mesma ordem.
  const savings = folhas.get('Savings')
  const alvosSavings: Celula[] = []
  for (let l = 3; l <= 60 && savings; l += 1) {
    if (/^save$/i.test(txt(savings.get(`C${l}`)))) alvosSavings.push(savings.get(`B${l}`) ?? 0)
  }

  const obj = folhas.get('Objetivos')
  if (obj) {
    const cAlvo = colunaDe(obj, /^euros/i) ?? 'B'
    const cPct = colunaDe(obj, /^percentagem/i) ?? 'C'
    for (let l = 2; l <= 40; l += 1) {
      const nome = txt(obj.get(`A${l}`))
      if (!nome || /^total/i.test(nome)) continue
      const meses: Record<string, number> = {}
      const pctMeses: Record<string, number> = {}
      for (let c = 1; c <= 120; c += 1) {
        const titulo = obj.get(`${coluna(c)}1`)
        const v = obj.get(`${coluna(c)}${l}`)
        // na folha, um mês sem percentagem fica a zero: isso é «por repartir», não «nada guardado»
        if (eData(titulo) && typeof v === 'number' && v > 0) meses[mesDaData(titulo)] = centimos(v)
        // cada mês tem a sua percentagem na coluna «% Mês» seguinte; o primeiro usa a geral
        const p = obj.get(`${coluna(c + 1)}${l}`)
        if (eData(titulo) && /% m/i.test(txt(obj.get(`${coluna(c + 1)}1`))) && typeof p === 'number' && p > 0) {
          const proximo = obj.get(`${coluna(c + 2)}1`)
          if (eData(proximo)) pctMeses[mesDaData(proximo)] = percentagem(p)
        }
      }
      const pctGeral = percentagem(obj.get(`${cPct}${l}`))
      const primeiro = mesesObjetivos[0]
      if (primeiro && pctMeses[primeiro] === undefined) pctMeses[primeiro] = pctGeral
      const alvoSavings = alvosSavings[orc.objetivos.length]
      orc.objetivos.push({ id: novoId(), nome, alvo: centimos(typeof alvoSavings === 'number' ? alvoSavings : obj.get(`${cAlvo}${l}`)), pct: pctGeral, inicial: iniciais.get(nome.toLowerCase()) ?? 0, meses, pctMeses })
    }
  }

  const inv = folhas.get('Investimentos')
  if (inv) {
    const cTicker = colunaDe(inv, /^nome da stock/i) ?? 'B'
    const cPct = colunaDe(inv, /^percentagem % objetivo/i) ?? 'C'
    const cQtd = colunaDe(inv, /^qtd\. de stocks/i) ?? 'D'
    const cPreco = colunaDe(inv, /^pre[çc]o da stock/i) ?? 'E'
    const cAtual = colunaDe(inv, /^percentagem % atualizada/i)
    for (let l = 2; l <= 17; l += 1) {
      const nome = txt(inv.get(`A${l}`))
      if (!nome) continue
      // cada mês tem três colunas: quantidade, percentagem e valor (com a data no título)
      const compras: Compra[] = []
      for (let c = 1; c <= 120; c += 1) {
        if (!/^qtd\. \+ m/i.test(txt(inv.get(`${coluna(c)}1`)))) continue
        const titulo = inv.get(`${coluna(c + 2)}1`)
        const qtd = num(inv.get(`${coluna(c)}${l}`))
        if (eData(titulo) && qtd > 0) compras.push({ mes: mesDaData(titulo), qtd, valor: centimos(inv.get(`${coluna(c + 2)}${l}`)) })
      }
      orc.investimentos.push({ id: novoId(), nome, ticker: txt(inv.get(`${cTicker}${l}`)), pctObjetivo: percentagem(inv.get(`${cPct}${l}`)), qtd: num(inv.get(`${cQtd}${l}`)), preco: centimos(inv.get(`${cPreco}${l}`)), precoData: hoje, compras, ...(cAtual && typeof inv.get(`${cAtual}${l}`) !== 'number' ? { foraDaCarteira: true } : {}) })
    }
  }

  const cob = folhas.get('Cobrança')
  if (cob) {
    const cPago = colunaDe(cob, /pagou/i) ?? 'D'
    const cData = String.fromCharCode(cPago.charCodeAt(0) + 1)
    const pagamentos: Pagamento[] = []
    for (let l = 2; l <= 200; l += 1) {
      const valor = centimos(cob.get(`${cPago}${l}`))
      if (valor) pagamentos.push({ valor, data: txt(cob.get(`${cData}${l}`)) })
    }
    orc.cobrancas.push({ id: novoId(), nome: 'Mãe', valor: centimos(cob.get('A1')), pagamentos })
  }

  const des = folhas.get('Desejos para projetos')
  if (des) {
    const col = (re: RegExp, reserva: string) => colunaDe(des, re) ?? reserva
    const [cQuem, cOque, cSite, cQtd, cValor, cPrio] = [col(/^quem/i, 'A'), col(/^o que/i, 'B'), col(/^site/i, 'C'), col(/^quantidade/i, 'D'), col(/^valor \(/i, 'E'), col(/^prioridade/i, 'G')]
    for (let l = 2; l <= 200; l += 1) {
      const oque = txt(des.get(`${cOque}${l}`))
      if (!oque) continue
      orc.desejos.push({ id: novoId(), quem: txt(des.get(`${cQuem}${l}`)), oque, site: txt(des.get(`${cSite}${l}`)), qtd: num(des.get(`${cQtd}${l}`)) || 1, valor: centimos(des.get(`${cValor}${l}`)), prioridade: txt(des.get(`${cPrio}${l}`)) })
    }
  }

  if (!orc.objetivos.length && !orc.investimentos.length && !orc.desejos.length) throw new Error('Não encontrei as folhas do Budget neste ficheiro.')
  return orc
}
