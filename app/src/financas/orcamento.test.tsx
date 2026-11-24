import { SubmenuFinancas } from './SubmenuFinancas'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { strToU8, zipSync } from 'fflate'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CopiaFinancas } from './CopiaFinancas'
import { cifrarCopia, decifrarCopia } from './cifraCopia'
import { EstatisticasFinancas } from './EstatisticasFinancas'
import { categoriaPorMes, categoriasQueSubiram, despesasPorCategoria, maioresComerciantes, matrizCategorias, movimentosDaCategoria, resumoPeriodo } from './estatisticas'
import { CertificadosPage } from './CertificadosPage'
import { avisosConta, dataParaAlvo, depoisDeImposto, estimarCarteira, limitarTaxaBase, normalizarCertificados, premioDoAno, projetar, proximoVencimento, valorEm, type Certificados } from './certificados'
import { crescimentoAnual, lerHistoricoDaPagina, lerHistoricos, mediaDaCarteira, resumirAcao, simbolosDigrin } from './historicoAcoes'
import { retornosDaMedia } from './cenarios'
import { OrcamentoView } from './OrcamentoView'
import { PartilhaFinancas } from './PartilhaFinancas'
import { ChaveErrada, cifrarFinancas, criarSincro, decifrarFinancas, gerarChave, juntarFinancas, limparChave, type RemoteFinancas } from './sincroFinancas'
import { VistaSimples } from './VistaSimples'
import { ESTADO_VAZIO, mesDaData, mesesComDados, normalizarEstado, resumirMes, type EstadoFinancas, type Movimento } from './movimentos'
import {
  ORCAMENTO_VAZIO,
  normalizarOrcamento,
  aplicarCertificados,
  registarCarteira,
  ritmoDoObjetivo,
  estadoInvestimentos,
  estadoObjetivos,
  evolucao,
  faltaCobrar,
  importarBudget,
  investidoPorMes,
  poupancaDoMes,
  repartir,
  totalDesejos,
  type Orcamento,
} from './orcamento'

vi.mock('../lib/sistema', () => ({ abrirExterno: vi.fn(), lerCotacao: vi.fn().mockRejectedValue(new Error('sem rede')), lerHistoricoAcao: vi.fn().mockRejectedValue(new Error('sem rede')), lerCambio: vi.fn().mockRejectedValue(new Error('sem rede')) }))

const mov = (id: string, data: string, centimos: number, categoria: string): Movimento => ({ id, data, descricao: '', comerciante: id, centimos, categoria, origem: 'manual' })
const ESTADO: EstadoFinancas = {
  regras: {},
  extra: [],
  movimentos: [
    mov('a', '2026-10-01', 200000, 'Rendimento'),
    mov('b', '2026-10-02', -100050, 'Compras'),
    mov('c', '2026-10-03', -5000, 'Transferência interna'),
    mov('d', '2026-11-01', 100000, 'Rendimento'),
    mov('e', '2026-11-02', -150000, 'Compras'),
  ],
}
const ESTADO_SEM_EXTRATO: EstadoFinancas = { movimentos: [], regras: {}, extra: [] }
const obj = (id: string, alvo: number, pct: number, inicial = 0) => ({ id, nome: id, alvo, pct, inicial })

describe('lógica do Budget', () => {
  it('poupança: parte da diferença, arredondada ao euro em direção a zero', () => {
    expect(poupancaDoMes(200000, 100050, 80)).toBe(79900)
    expect(poupancaDoMes(100000, 150000, 80)).toBe(-40000)
    expect(poupancaDoMes(100000, 100000, 80)).toBe(0)
  })

  it('evolução por mês, sem transferências internas', () => {
    const m = evolucao(ESTADO, ORCAMENTO_VAZIO)
    expect(m[0]).toEqual({ mes: '2026-10', entradas: 200000, despesas: 100050, diferenca: 99950, poupanca: 79900, origem: 'extrato' })
    expect(m[1].diferenca).toBe(-50000)
  })

  it('objetivos: só soma o que foi confirmado; a percentagem fica como sugestão', () => {
    const meses = [{ mes: 'a', entradas: 0, despesas: 0, diferenca: 0, poupanca: 100000 }, { mes: 'b', entradas: 0, despesas: 0, diferenca: 0, poupanca: 50000 }]
    const [o] = estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [{ ...obj('x', 100000, 25, 10000), meses: { b: 12500 } }] }, meses)
    expect(o.guardado).toBe(10000 + 12500)
    expect(o.linhas).toEqual([
      { mes: 'a', noMes: 0, acumulado: 10000, falta: 90000, pct: 25, confirmado: false, sugestao: 25000 },
      { mes: 'b', noMes: 12500, acumulado: 22500, falta: 77500, pct: 25, confirmado: true, sugestao: 0 },
    ])
    expect(o.falta).toBe(100000 - o.guardado)
    expect(o.porMes).toBe(12500)
    expect(o.mesesEmFalta).toBe(Math.ceil(o.falta / o.porMes))
    expect(estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [obj('y', 100, 10, 100)] }, [])[0]).toMatchObject({ falta: 0, progresso: 1, mesesEmFalta: 0 })
    expect(estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [obj('z', 100, 10)] }, [])[0].mesesEmFalta).toBeNull()
  })

  it('objetivos: nunca há valores negativos', () => {
    const meses = [{ mes: 'a', entradas: 0, despesas: 0, diferenca: 0, poupanca: -50000 }]
    const [o] = estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [{ ...obj('x', 100000, 25, -295500), meses: { a: -100 } }] }, meses)
    expect(o.guardado).toBe(0)
    expect(o.linhas[0]).toMatchObject({ noMes: 0, sugestao: 0 })
  })

  it('num mês com folha e extrato vale a folha, e os objetivos usam o valor da folha', () => {
    const orc = { ...ORCAMENTO_VAZIO, historico: [{ mes: '2026-10', entradas: 500000, despesas: 100000, poupanca: 320000 }], objetivos: [{ ...obj('x', 1000000, 50), meses: { '2026-10': 111100 } }] }
    const m = evolucao(ESTADO, orc)
    expect(m.map((x) => [x.mes, x.origem])).toEqual([['2026-10', 'folha'], ['2026-11', 'extrato']])
    expect(m[0].poupanca).toBe(320000)
    const [o] = estadoObjetivos(orc, m)
    expect(o.linhas[0].noMes).toBe(111100)
    // mês negativo no extrato: não tira dinheiro ao objetivo
    expect(o.linhas[1].noMes).toBe(0)
  })

  it('o mês começa no dia do ordenado', () => {
    expect(mesDaData('2026-10-27', 28)).toBe('2026-10')
    expect(mesDaData('2026-10-28', 28)).toBe('2026-11')
    expect(mesDaData('2026-12-29', 28)).toBe('2027-01')
    expect(mesDaData('2026-12-29', 1)).toBe('2026-12')
    const mov = (data: string, centimos: number) => ({ id: data, data, descricao: '', comerciante: '', centimos, categoria: 'Lazer' })
    const estado = { ...ESTADO_VAZIO, movimentos: [mov('2026-10-29', 129033), mov('2026-11-05', -5000), mov('2026-11-28', 129033)], orcamento: { ...ORCAMENTO_VAZIO, diaInicio: 28 } } as EstadoFinancas
    expect(mesesComDados(estado)).toEqual(['2026-11', '2026-12'])
    expect(resumirMes(estado, '2026-11')).toMatchObject({ entradas: { total: 129033 }, despesas: { total: 5000 } })
  })

  it('objetivos: nada entra antes da data de início', () => {
    const meses = [{ mes: '2026-10', entradas: 0, despesas: 0, diferenca: 0, poupanca: 100000 }, { mes: '2026-11', entradas: 0, despesas: 0, diferenca: 0, poupanca: 100000 }]
    const [o] = estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [{ ...obj('x', 100000, 10), inicio: '2026-11-01' }] }, meses)
    expect(o.linhas.map((l) => l.sugestao)).toEqual([0, 10000])
    expect(o.guardado).toBe(0)
  })

  it('prevê o mês em que o objetivo fica cumprido', () => {
    const meses = [{ mes: '2026-11', entradas: 0, despesas: 0, diferenca: 0, poupanca: 100000 }]
    const [o] = estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [obj('x', 200000, 50)] }, meses)
    expect(o).toMatchObject({ mesesEmFalta: 4, previsao: '2027-03' })
  })

  it('reparte um valor pelas percentagens e soma as compras por mês', () => {
    const orc = { ...ORCAMENTO_VAZIO, investimentos: [
      { id: 'a', nome: 'A', ticker: '', pctObjetivo: 75, qtd: 0, preco: 1000, precoData: '', compras: [{ mes: '2026-02', qtd: 1, valor: 1000 }, { mes: '2026-01', qtd: 1, valor: 500 }] },
      { id: 'b', nome: 'B', ticker: '', pctObjetivo: 25, qtd: 0, preco: 0, precoData: '', compras: [{ mes: '2026-02', qtd: 1, valor: 200 }] },
      { id: 'c', nome: 'C', ticker: '', pctObjetivo: 0, qtd: 0, preco: 1, precoData: '' },
    ] }
    expect(repartir(orc, 10000)).toEqual([{ id: 'a', nome: 'A', valor: 7500, qtd: 7.5 }, { id: 'b', nome: 'B', valor: 2500, qtd: 0 }])
    expect(repartir(orc, 0)).toEqual([])
    expect(investidoPorMes(orc)).toEqual([{ mes: '2026-01', valor: 500 }, { mes: '2026-02', valor: 1200 }])
  })

  it('investimentos: ganho e perda a partir do preço médio', () => {
    const base = { ticker: 'T', pctObjetivo: 0, precoData: '' }
    const orc = { ...ORCAMENTO_VAZIO, investimentos: [
      { ...base, id: 'a', nome: 'A', qtd: 2, preco: 1500, precoMedio: 1000 },
      { ...base, id: 'b', nome: 'B', qtd: 1, preco: 500, precoMedio: 1000 },
      { ...base, id: 'c', nome: 'C', qtd: 1, preco: 500 },
      { ...base, id: 'd', nome: 'D', qtd: 0, preco: 500, precoMedio: 1000 },
    ] }
    const r = estadoInvestimentos(orc)
    expect(r.linhas[0]).toMatchObject({ ganho: 1000, ganhoPct: 50 })
    expect(r.linhas[1]).toMatchObject({ ganho: -500, ganhoPct: -50 })
    expect(r.linhas[2].ganho).toBeUndefined()
    expect(r.linhas[3].ganho).toBeUndefined()
    expect(r.ganho).toBe(500)
    expect(r.ganhoPct).toBeCloseTo(16.67, 2)
    expect(r.comMedia).toBe(2)
  })

  it('investimentos: total, percentagem atual e desvio do objetivo', () => {
    const r = estadoInvestimentos({ ...ORCAMENTO_VAZIO, investimentos: [
      { id: 'a', nome: 'A', ticker: '', pctObjetivo: 50, qtd: 2, preco: 1000, precoData: '' },
      { id: 'b', nome: 'B', ticker: '', pctObjetivo: 50, qtd: 0.5, preco: 12000, precoData: '' },
    ] })
    expect(r.total).toBe(8000)
    expect(r.linhas[0]).toMatchObject({ total: 2000, pctAtual: 25, desvio: 2000 })
    expect(r.linhas[1].desvio).toBe(-2000)
  })

  it('os Certificados somam ao total mas não entram nas percentagens, como na folha', () => {
    const r = estadoInvestimentos({ ...ORCAMENTO_VAZIO, investimentos: [
      { id: 'c', nome: 'Certificados', ticker: '', pctObjetivo: 0, qtd: 1, preco: 9000, precoData: '', foraDaCarteira: true },
      { id: 'a', nome: 'A', ticker: '', pctObjetivo: 100, qtd: 1, preco: 1000, precoData: '' },
    ] })
    expect(r).toMatchObject({ total: 10000, carteira: 1000 })
    expect(r.linhas[0]).toMatchObject({ pctAtual: 0, desvio: 0 })
    expect(r.linhas[1]).toMatchObject({ pctAtual: 100, desvio: 0 })
  })

  it('cobrança e desejos', () => {
    expect(faltaCobrar({ id: 'c', nome: 'M', valor: 1000, pagamentos: [{ valor: 300, data: '' }] })).toBe(700)
    expect(totalDesejos([{ id: 'd', quem: '', oque: '', site: '', qtd: 2, valor: 500, prioridade: '' }])).toBe(1000)
  })

  it('o orçamento fica guardado e os dados antigos continuam a abrir', () => {
    const e = normalizarEstado(JSON.stringify({ movimentos: [], regras: {}, extra: [], orcamento: { objetivos: [{ id: 'a', nome: 'A', alvo: '5', pct: 10 }, null] } }))
    expect(e.orcamento?.objetivos).toEqual([{ id: 'a', nome: 'A', alvo: 5, pct: 10, inicial: 0 }])
    expect(e.orcamento?.pctPoupanca).toBe(80)
    expect(normalizarEstado(JSON.stringify({ movimentos: [] })).orcamento).toBeUndefined()
  })
})

function celula(ref: string, v: string | number) {
  return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`
}
function folha(linhas: Record<string, string | number>) {
  const c = Object.entries(linhas).map(([r, v]) => celula(r, v)).join('')
  return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row>${c}</row></sheetData></worksheet>`
}
// fflate só reconhece os bytes criados no mesmo ambiente do teste
const u8 = (t: string) => new Uint8Array(strToU8(t))
function livro(folhas: Record<string, Record<string, string | number>>) {
  const nomes = Object.keys(folhas)
  const ficheiros: Record<string, Uint8Array> = {
    'xl/workbook.xml': u8(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="r${i}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': u8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nomes.map((_, i) => `<Relationship Id="r${i}" Target="worksheets/s${i}.xml"/>`).join('')}</Relationships>`),
  }
  nomes.forEach((n, i) => { ficheiros[`xl/worksheets/s${i}.xml`] = u8(folha(folhas[n])) })
  return zipSync(ficheiros)
}
let n = 0
const id = () => `i${(n += 1)}`

describe('importar o ficheiro Budget', () => {
  it('encontra os dados pelos títulos das colunas', () => {
    const r = importarBudget(livro({
      Calcs: { B1: 46023, C1: 46054, D1: 46082, A2: 'Rendimentos', B2: 2000, C2: 2100, D2: 0, A3: 'Despesas', B3: 1000, C3: 1100, D3: 900, A4: 'Savings', B4: 800, C4: 800, D4: -720 },
      Objetivos: { A1: 'Quais Objetivos?', C1: 'Euros €', B1: 'Percentagem?', D1: 46023, E1: '% Mês', F1: 46054, A2: 'Férias', C2: 1000, B2: 0.25, D2: 200, E2: 0.25, F2: 200, A3: 'Total:', C3: 1 },
      'Savings Existentes': { A2: 'Férias\n', B2: 50 },
      Savings: { A3: 'Férias', B3: 1500, C3: 'Save', C4: 'Missing' },
      Investimentos: { A1: 'Objetivos', B1: 'Nome da Stock', C1: 'Percentagem % Objetivo', D1: 'Qtd. de Stocks', E1: 'Preço da Stock', F1: 'Qtd. + Mês', G1: '%', H1: 46054, I1: 'Percentagem % Atualizada', A3: 'Certificados', D3: 10, E3: 1, A4: 'S-X', B4: 'X', C4: 0.5, D4: 2.5, E4: 10.5, F4: 0.5, H4: 5.25, I4: 1 },
      Cobrança: { A1: 500, D1: 'Mãe Pagou', D2: 15, E2: '14/04', D3: 10 },
      'Desejos para projetos': { A1: 'Quem?', B1: 'O que?', C1: 'Site', D1: 'Quantidade', E1: 'Valor (unidade)', G1: 'Prioridade', A2: 'F', B2: 'RAM', C2: 'https://x.pt', D2: 2, E2: 30, G2: 'Alta' },
    }), '2026-11-06', id)
    expect(r.historico).toEqual([{ mes: '2026-01', entradas: 200000, despesas: 100000, poupanca: 80000 }, { mes: '2026-02', entradas: 210000, despesas: 110000, poupanca: 80000 }])
    expect(r.objetivos[0].meses).toEqual({ '2026-01': 20000, '2026-02': 20000 })
    expect(r.investimentos[1].compras).toEqual([{ mes: '2026-02', qtd: 0.5, valor: 525 }])
    expect(r.objetivos).toHaveLength(1)
    expect(r.objetivos[0]).toMatchObject({ nome: 'Férias', alvo: 150000, pct: 25, inicial: 5000 })
    expect(r.investimentos[0]).toMatchObject({ nome: 'Certificados', foraDaCarteira: true })
    expect(r.investimentos[1].foraDaCarteira).toBeUndefined()
    expect(r.investimentos[1]).toMatchObject({ nome: 'S-X', ticker: 'X', pctObjetivo: 50, qtd: 2.5, preco: 1050, precoData: '2026-11-06' })
    expect(r.cobrancas[0]).toMatchObject({ nome: 'Mãe', valor: 50000, pagamentos: [{ valor: 1500, data: '14/04' }, { valor: 1000, data: '' }] })
    expect(r.desejos[0]).toMatchObject({ quem: 'F', oque: 'RAM', qtd: 2, valor: 3000, prioridade: 'Alta' })
  })

  it('um mês por repartir na folha usa a percentagem geral do objetivo', () => {
    const r = importarBudget(livro({
      Calcs: { A2: 'Rendimentos', B2: 2000, C2: 3000, A3: 'Despesas', B3: 1000, C3: 1000, A4: 'Savings', B4: 800, C4: 1600 },
      Objetivos: { A1: 'Quais Objetivos?', B1: 'Euros €', C1: 'Percentagem?', D1: 46023, E1: '% Mês', F1: 46054, A2: 'Férias', B2: 1000, C2: 0.5, D2: 400, E2: 0, F2: 0 },
    }), 'h', id)
    expect(r.objetivos[0].meses).toEqual({ '2026-01': 40000 })
    expect(r.objetivos[0].pctMeses).toEqual({ '2026-01': 50 })
    const [o] = estadoObjetivos(r, evolucao(ESTADO_SEM_EXTRATO, r))
    expect(o.linhas.map((l) => [l.noMes, l.sugestao, l.pct])).toEqual([[40000, 0, 50], [0, 80000, 50]])
  })

  it('recusa ficheiros que não são o Budget', () => {
    expect(() => importarBudget(livro({ Outra: { A1: 'x' } }), 'h', id)).toThrow(/Budget/)
    expect(() => importarBudget(strToU8('lixo'), 'h', id)).toThrow()
  })
})

describe('páginas do menu lateral', () => {
  const orc = { ...ORCAMENTO_VAZIO, objetivos: [obj('Férias', 100000, 50)], investimentos: [{ id: 'i', nome: 'X', ticker: '', pctObjetivo: 100, qtd: 1, preco: 1000, precoData: '2026-01-01' }], desejos: [{ id: 'd', quem: '', oque: 'RAM', site: '', qtd: 1, valor: 1, prioridade: '' }] }
  const ver = (parte: 'tudo' | 'objetivos' | 'investimentos') => render(<OrcamentoView parte={parte} estado={ESTADO} orc={orc} hoje="2026-11-06" onMudar={vi.fn()} />)

  it('Objetivos mostra só objetivos, com os valores prontos a alterar', () => {
    ver('objetivos')
    expect(screen.getByRole('textbox', { name: 'Objetivo de Férias' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Preço de X' })).toBeNull()
    expect(screen.queryByText('RAM')).toBeNull()
  })

  it('Investimentos mostra só investimentos, com os valores prontos a alterar', () => {
    ver('investimentos')
    expect(screen.getByRole('textbox', { name: 'Preço de X' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Objetivo de Férias' })).toBeNull()
  })

  it('guarda o preço médio em cêntimos e mostra-o na tabela', async () => {
    const base = { id: 'i', nome: 'X', ticker: 'XPTO', pctObjetivo: 100, qtd: 1, preco: 1000, precoData: '2026-01-01', cotacaoEm: '2026-11-06' }
    const onMudar = vi.fn()
    const { unmount } = render(<OrcamentoView parte="investimentos" estado={ESTADO} orc={{ ...ORCAMENTO_VAZIO, investimentos: [base] }} hoje="2026-11-06" onMudar={onMudar} />)
    await userEvent.clear(screen.getByRole('textbox', { name: 'Preço médio de X' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Preço médio de X' }), '12,50')
    await userEvent.tab()
    expect(onMudar.mock.lastCall?.[0].investimentos[0].precoMedio).toBe(1250)
    unmount()

    render(<OrcamentoView parte="tudo" estado={ESTADO} orc={{ ...ORCAMENTO_VAZIO, investimentos: [{ ...base, precoMedio: 1250 }] }} hoje="2026-11-06" onMudar={vi.fn()} />)
    expect(screen.getByRole('columnheader', { name: 'Preço médio' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: /12,50/ })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: /−2,50.*[(]−20/ })).toBeInTheDocument()
  })

  it('mostra o câmbio e a cotação em dólares ao lado do preço em euros', () => {
    const i = { id: 'i', nome: 'X', ticker: 'XPTO', pctObjetivo: 100, qtd: 1, preco: 8000, precoData: '2026-11-06', cotacaoEm: '2026-11-06', precoOrigem: { valor: 100, moeda: 'USD' as const, cambio: 1.1165 } }
    render(<OrcamentoView parte="tudo" estado={ESTADO} orc={{ ...ORCAMENTO_VAZIO, investimentos: [i] }} hoje="2026-11-06" onMudar={vi.fn()} />)
    expect(screen.getByText('Câmbio do BCE')).toBeInTheDocument()
    expect(screen.getByText(/1 € = 1,1165 \$/)).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: /80,00.*100,00 \$/ })).toBeInTheDocument()
  })

  it('o preço médio sobrevive a guardar e voltar a ler', () => {
    const estado = normalizarEstado(JSON.stringify({ movimentos: [], orcamento: { investimentos: [{ id: 'i', nome: 'X', ticker: 'XPTO', precoMedio: 1250 }] } }))
    expect(estado.orcamento?.investimentos[0].precoMedio).toBe(1250)
  })

  it('o separador Orçamento mantém todas as secções', () => {
    ver('tudo')
    expect(screen.getByText('RAM')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Objetivos' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Investimentos' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Rendimentos e despesas' })).toBeInTheDocument()
  })

  it('o submenu indica a página aberta e muda de página', async () => {
    const escolher = vi.fn()
    render(<SubmenuFinancas parte="objetivos" onEscolher={escolher} />)
    expect(screen.getByRole('button', { name: 'Objetivos' })).toHaveAttribute('aria-current', 'page')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Investimentos' }))
    expect(escolher).toHaveBeenCalledWith('investimentos')
  })
})

function Montado({ inicial, onMudar }: { inicial: Orcamento; onMudar: (o: Orcamento) => void }) {
  const [orc, setOrc] = useState(inicial)
  return <OrcamentoView estado={ESTADO} orc={orc} hoje="2026-11-06" onMudar={(o) => { setOrc(o); onMudar(o) }} />
}

describe('OrcamentoView', () => {
  it('edita um objetivo, recusa valores inválidos e soma compras', async () => {
    const onMudar = vi.fn()
    render(<Montado onMudar={onMudar} inicial={{ ...ORCAMENTO_VAZIO, objetivos: [obj('Férias', 100000, 50)], investimentos: [{ id: 'i', nome: 'X', ticker: '', pctObjetivo: 100, qtd: 1, preco: 1000, precoData: '2026-01-01' }] }} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Editar objetivos' }))
    await user.click(screen.getByRole('button', { name: 'Editar investimentos' }))
    const alvo = screen.getByRole('textbox', { name: 'Objetivo de Férias' })
    await user.clear(alvo)
    await user.type(alvo, 'abc')
    await user.tab()
    expect(onMudar).not.toHaveBeenCalled()
    expect(alvo).toHaveValue('1000')
    await user.clear(alvo)
    await user.type(alvo, '2000,50')
    await user.tab()
    expect(onMudar.mock.lastCall?.[0].objetivos[0].alvo).toBe(200050)
    await user.type(screen.getByRole('textbox', { name: 'Quantidade comprada de X' }), '0,5')
    await user.click(screen.getByRole('button', { name: 'Somar' }))
    expect(onMudar.mock.lastCall?.[0].investimentos[0].qtd).toBe(1.5)
    expect(onMudar.mock.lastCall?.[0].investimentos[0].compras).toEqual([{ mes: '2026-11', qtd: 0.5, valor: 500 }])
    const preco = screen.getByRole('textbox', { name: 'Preço de X' })
    await user.clear(preco)
    await user.type(preco, '12')
    await user.tab()
    expect(onMudar.mock.lastCall?.[0].investimentos[0]).toMatchObject({ preco: 1200, precoData: '2026-11-06' })
  })

  it('avisa quando o ficheiro não serve e não altera nada', async () => {
    const onMudar = vi.fn()
    render(<Montado onMudar={onMudar} inicial={ORCAMENTO_VAZIO} />)
    const campo = document.querySelector('input[accept=".xlsx"]') as HTMLInputElement
    await userEvent.setup().upload(campo, new File(['lixo'], 'a.xlsx'))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Nada foi alterado'))
    expect(onMudar).not.toHaveBeenCalled()
  })

  it('um objetivo sem valor não aparece como cumprido, e os números usam vírgula', () => {
    render(<Montado onMudar={vi.fn()} inicial={{ ...ORCAMENTO_VAZIO, objetivos: [obj('Vazio', 0, 12.5)] }} />)
    expect(screen.getByText('sem valor definido')).toBeInTheDocument()
    expect(screen.queryByText('Atingido')).toBeNull()
    expect(screen.queryByText('Cumprido')).toBeNull()
    expect(screen.getAllByText('12,5%').length).toBeGreaterThan(0)
  })

  it('importar pode ser anulado', async () => {
    const onMudar = vi.fn()
    const inicial = { ...ORCAMENTO_VAZIO, objetivos: [obj('Antigo', 100, 100)] }
    render(<Montado onMudar={onMudar} inicial={inicial} />)
    const user = userEvent.setup()
    const ficheiro = new File([new Uint8Array(livro({ Objetivos: { A1: 'Quais Objetivos?', B1: 'Euros €', C1: 'Percentagem?', A2: 'Novo', B2: 10, C2: 1 } }))], 'b.xlsx')
    await user.upload(document.querySelector('input[accept=".xlsx"]') as HTMLInputElement, ficheiro)
    await user.click(await screen.findByRole('button', { name: 'Anular' }))
    expect(onMudar.mock.lastCall?.[0].objetivos[0].nome).toBe('Antigo')
    expect(screen.getByRole('status')).toHaveTextContent('Voltou tudo')
  })

  it('adiciona desejos e mostra o total', async () => {
    const onMudar = vi.fn()
    render(<Montado onMudar={onMudar} inicial={ORCAMENTO_VAZIO} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Novo desejo' }), 'RAM')
    await user.type(screen.getByRole('textbox', { name: 'Valor do desejo' }), '30{Enter}')
    expect(screen.getByText(/Total 30,00/)).toBeInTheDocument()
  })
})

describe('prazos dos objetivos', () => {
  const estadoDe = (p: Partial<ReturnType<typeof estadoObjetivos>[number]>) => ({ ...estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [obj('F', 120000, 100)] }, [])[0], ...p })
  it('diz quanto falta por mês, contando o mês em curso', () => {
    expect(ritmoDoObjetivo(estadoDe({ prazo: '2026-12', falta: 1000, porMes: 600 }), '2026-11-06')).toEqual({ porMes: 500, meses: 2, atrasado: false })
    expect(ritmoDoObjetivo(estadoDe({ prazo: '2026-12', falta: 1000, porMes: 400 }), '2026-11-06')?.atrasado).toBe(true)
  })
  it('prazo passado está atrasado; sem prazo ou cumprido não diz nada', () => {
    expect(ritmoDoObjetivo(estadoDe({ prazo: '2026-10', falta: 1000 }), '2026-11-06')).toEqual({ porMes: 1000, meses: 0, atrasado: true })
    expect(ritmoDoObjetivo(estadoDe({}), '2026-11-06')).toBeNull()
    expect(ritmoDoObjetivo(estadoDe({ prazo: '2026-12', falta: 0 }), '2026-11-06')).toBeNull()
  })
  it('o prazo sobrevive a guardar e recusa valores estranhos', () => {
    const lido = normalizarOrcamento({ objetivos: [{ id: 'a', prazo: '2027-01' }, { id: 'b', prazo: 'amanhã' }] })
    expect(lido?.objetivos[0].prazo).toBe('2027-01')
    expect(lido?.objetivos[1].prazo).toBeUndefined()
  })
})

describe('evolução da carteira', () => {
  const inv = { id: 'i', nome: 'X', ticker: 'X', pctObjetivo: 100, qtd: 2, preco: 1000, precoData: '' }
  it('guarda um ponto por dia, ordenado', () => {
    const a = registarCarteira({ ...ORCAMENTO_VAZIO, investimentos: [inv] }, '2026-11-06')
    const b = registarCarteira({ ...a, investimentos: [{ ...inv, preco: 1500 }] }, '2026-11-06')
    expect(b.historicoCarteira).toEqual([{ data: '2026-11-06', total: 3000, carteira: 3000 }])
    expect(registarCarteira(b, '2026-11-05').historicoCarteira?.map((p) => p.data)).toEqual(['2026-11-05', '2026-11-06'])
    expect(normalizarOrcamento(JSON.parse(JSON.stringify(b)))?.historicoCarteira).toHaveLength(1)
  })
  it('mostra o gráfico só com dois pontos ou mais', () => {
    const ver = (n: number) => render(<OrcamentoView parte="investimentos" estado={ESTADO} hoje="2026-11-06" onMudar={vi.fn()} orc={{ ...ORCAMENTO_VAZIO, investimentos: [{ ...inv, ticker: '' }], historicoCarteira: Array.from({ length: n }, (_, i) => ({ data: `2026-11-0${i + 1}`, total: 1000 + i * 100, carteira: 1000 + i * 100 })) }} />)
    const { unmount } = ver(1)
    expect(screen.getByText(/a partir do segundo dia/)).toBeInTheDocument()
    unmount()
    ver(2)
    expect(screen.getByRole('img', { name: /Evolução da carteira/ })).toBeInTheDocument()
  })
})

describe('cópia das Finanças', () => {
  const estado: EstadoFinancas = { ...ESTADO, orcamento: { ...ORCAMENTO_VAZIO, pctPoupanca: 70 } }
  const PASSE = 'uma palavra-passe longa'

  it('abre com a palavra-passe certa e não traz os dados em claro', async () => {
    const texto = await cifrarCopia(estado, PASSE, 1000)
    expect(texto).not.toContain('Rendimento')
    const lido = await decifrarCopia(texto, PASSE)
    expect(lido.movimentos).toHaveLength(estado.movimentos.length)
    expect(lido.orcamento?.pctPoupanca).toBe(70)
  })

  it('recusa palavra errada, ficheiro alterado, outro ficheiro e passe curta', async () => {
    const texto = await cifrarCopia(estado, PASSE, 1000)
    await expect(decifrarCopia(texto, 'outra palavra-passe')).rejects.toThrow(/errada/)
    const f = JSON.parse(texto) as { dados: string }
    const alterado = JSON.stringify({ ...f, dados: `${f.dados[0] === 'A' ? 'B' : 'A'}${f.dados.slice(1)}` })
    await expect(decifrarCopia(alterado, PASSE)).rejects.toThrow(/alterado/)
    await expect(decifrarCopia('{}', PASSE)).rejects.toThrow(/não é uma cópia/)
    await expect(decifrarCopia('coisa', PASSE)).rejects.toThrow(/não é uma cópia/)
    await expect(decifrarCopia(JSON.stringify({ ...f, iteracoes: 99999999999 }), PASSE)).rejects.toThrow(/não é uma cópia/)
    await expect(cifrarCopia(estado, 'curta')).rejects.toThrow(/12/)
  })

  it('no ecrã, pede palavras iguais e não mostra a palavra-passe', async () => {
    const guardar = vi.fn()
    render(<CopiaFinancas estado={estado} hoje="2026-11-06" onRepor={vi.fn()} guardarFicheiro={guardar} />)
    const user = userEvent.setup()
    const campos = document.querySelectorAll<HTMLInputElement>('input[type="password"]')
    expect(campos).toHaveLength(3)
    await user.type(campos[0], PASSE)
    await user.type(campos[1], 'diferente diferente')
    await user.click(screen.getByRole('button', { name: 'Criar cópia' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/não são iguais/)
    expect(guardar).not.toHaveBeenCalled()
  })
})

describe('vista simples', () => {
  it('mostra o estado, sem campos para preencher', () => {
    const orc = { ...ORCAMENTO_VAZIO, objetivos: [{ ...obj('Férias', 100000, 100), inicial: 25000, prazo: '2026-11' }], investimentos: [{ id: 'i', nome: 'X', ticker: 'X', pctObjetivo: 100, qtd: 1, preco: 5000, precoData: '' }] }
    const { container } = render(<VistaSimples estado={{ movimentos: [], regras: {}, extra: [] }} orc={orc} hoje="2026-11-06" />)
    expect(screen.getByText('Férias')).toBeInTheDocument()
    expect(screen.getByText('25%')).toBeInTheDocument()
    expect(screen.getByText(/Atrasado/)).toBeInTheDocument()
    expect(container.querySelectorAll('input, select, textarea')).toHaveLength(0)
  })
  it('sem dados, explica como os trazer', () => {
    render(<VistaSimples estado={{ movimentos: [], regras: {}, extra: [] }} orc={ORCAMENTO_VAZIO} hoje="2026-11-06" />)
    expect(screen.getByText(/Abre aqui as Finanças partilhadas/)).toBeInTheDocument()
  })
})

describe('Finanças partilhadas', () => {
  const m = (id: string, categoria: string | null = null): Movimento => ({ id, data: '2026-10-01', descricao: '', comerciante: id, centimos: -100, categoria, origem: categoria ? 'manual' : null })
  const vazio: EstadoFinancas = { movimentos: [], regras: {}, extra: [] }
  const cofre = () => {
    const d = new Map<string, string>()
    return { ler: async (k: string) => d.get(k) ?? null, guardar: async (k: string, v: string) => { d.set(k, v) }, d }
  }
  const nuvem = (emCasa = true) => {
    const s: { cifrado: string | null; versao: number } = { cifrado: null, versao: 0 }
    const r: RemoteFinancas = {
      ler: async () => (emCasa ? { ...s } : null),
      gravar: async (c, v) => {
        if (v !== s.versao) return null
        s.cifrado = c
        s.versao += 1
        return s.versao
      },
    }
    return { s, r }
  }

  it('o código é forte, aceita-se com minúsculas e recusa lixo', () => {
    const c = gerarChave()
    expect(c).toMatch(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/)
    expect(gerarChave()).not.toBe(c)
    expect(limparChave(c.toLowerCase().replace(/-/g, ' '))).toBe(c)
    expect(limparChave('curto')).toBeNull()
  })

  it('na nuvem só fica texto ilegível, e a chave errada não abre', async () => {
    const e = { ...vazio, movimentos: [{ ...m('a'), descricao: 'SEGREDO' }] }
    const c = gerarChave()
    const t = await cifrarFinancas(e, c)
    expect(t).not.toContain('SEGREDO')
    expect((await decifrarFinancas(t, c)).movimentos[0].descricao).toBe('SEGREDO')
    await expect(decifrarFinancas(t, gerarChave())).rejects.toBeInstanceOf(ChaveErrada)
  })

  it('junta movimentos, associações e objetivos dos dois', () => {
    const base: EstadoFinancas = { ...vazio, movimentos: [m('a')], regras: { x: 'Casa' }, orcamento: ORCAMENTO_VAZIO }
    const l: EstadoFinancas = { ...base, movimentos: [m('a', 'Casa'), m('b')], regras: { x: 'Casa', y: 'Lazer' }, orcamento: { ...ORCAMENTO_VAZIO, objetivos: [obj('L', 1, 1)] } }
    const r: EstadoFinancas = { ...base, movimentos: [m('a'), m('c')], regras: {}, orcamento: { ...ORCAMENTO_VAZIO, pctPoupanca: 50, objetivos: [{ ...obj('R', 1, 1), id: 'outro' }] } }
    const j = juntarFinancas(base, l, r)
    expect(j.movimentos.map((x) => x.id).sort()).toEqual(['a', 'b', 'c'])
    expect(j.movimentos.find((x) => x.id === 'a')?.categoria).toBe('Casa')
    expect(j.regras).toEqual({ y: 'Lazer' })
    expect(j.orcamento?.objetivos).toHaveLength(2)
    expect(j.orcamento?.pctPoupanca).toBe(50)
  })

  it('duas contas ficam iguais, sem perder o de nenhuma', async () => {
    const { r } = nuvem()
    const a = criarSincro(cofre(), 'a', r)
    const b = criarSincro(cofre(), 'b', r)
    expect(await a.estado()).toBe('porAtivar')
    const { chave } = await a.ativar({ ...vazio, movimentos: [m('a')] })
    expect(await a.estado()).toBe('ativa')
    expect(await b.estado()).toBe('precisaCodigo')
    const jb = await b.entrar(chave, { ...vazio, movimentos: [m('b')] })
    expect(jb.movimentos.map((x) => x.id).sort()).toEqual(['a', 'b'])
    const ja = await a.sincronizar({ ...vazio, movimentos: [m('a'), m('novo')] })
    expect(ja.movimentos.map((x) => x.id).sort()).toEqual(['a', 'b', 'novo'])
    // o que a outra conta acrescentou e esta ainda não viu fica
    const visto = await b.sincronizar(jb)
    expect(visto.movimentos.map((x) => x.id).sort()).toEqual(['a', 'b', 'novo'])
    // depois de visto, apagar é mesmo apagar, nos dois lados
    const apagado = await b.sincronizar({ ...visto, movimentos: visto.movimentos.filter((x) => x.id !== 'novo') })
    expect(apagado.movimentos.map((x) => x.id).sort()).toEqual(['a', 'b'])
    expect((await a.sincronizar(ja)).movimentos.map((x) => x.id).sort()).toEqual(['a', 'b'])
  })

  it('com o código errado não grava por cima', async () => {
    const { s, r } = nuvem()
    await criarSincro(cofre(), 'a', r).ativar({ ...vazio, movimentos: [m('a')] })
    const antes = s.cifrado
    await expect(criarSincro(cofre(), 'b', r).entrar(gerarChave(), vazio)).rejects.toBeInstanceOf(ChaveErrada)
    await expect(criarSincro(cofre(), 'b', r).entrar('lixo', vazio)).rejects.toThrow(/válido/)
    expect(s.cifrado).toBe(antes)
  })

  it('sem casa ou sem ativar não envia nada', async () => {
    const { s, r } = nuvem(false)
    const st = criarSincro(cofre(), 'a', r)
    expect(await st.estado()).toBe('semCasa')
    const e = { ...vazio, movimentos: [m('a')] }
    expect(await st.sincronizar(e)).toBe(e)
    expect(s.cifrado).toBeNull()
    const n = nuvem()
    expect(await criarSincro(cofre(), 'x', n.r).sincronizar(e)).toBe(e)
    expect(n.s.cifrado).toBeNull()
  })

  it('num conflito volta a ler e junta', async () => {
    const { s, r } = nuvem()
    const ca = cofre()
    const a = criarSincro(ca, 'a', r)
    const { chave } = await a.ativar({ ...vazio, movimentos: [m('a')] })
    const b = criarSincro(cofre(), 'b', r)
    await b.entrar(chave, vazio)
    const gravar = r.gravar
    let primeira = true
    r.gravar = async (c, v) => {
      if (primeira) {
        primeira = false
        s.cifrado = await cifrarFinancas({ ...vazio, movimentos: [m('a'), m('dela')] }, chave)
        s.versao += 1
        return null
      }
      return gravar(c, v)
    }
    const j = await a.sincronizar({ ...vazio, movimentos: [m('a'), m('meu')] })
    expect(j.movimentos.map((x) => x.id).sort()).toEqual(['a', 'dela', 'meu'])
  })

  it('no ecrã: ativar mostra o código; a outra conta escreve-o', async () => {
    const { r } = nuvem()
    const onJuntado = vi.fn()
    const sa = criarSincro(cofre(), 'a', r)
    const { unmount } = render(<PartilhaFinancas sincro={sa} estado={vazio} onJuntado={onJuntado} />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /Partilhar as Finanças/ }))
    const codigo = (await screen.findByText(/^([0-9A-Z]{4}-){7}/)).textContent!
    expect(onJuntado).toHaveBeenCalled()
    unmount()
    render(<PartilhaFinancas sincro={criarSincro(cofre(), 'b', r)} estado={vazio} onJuntado={onJuntado} />)
    await user.type(await screen.findByRole('textbox', { name: 'Código das Finanças' }), 'ERRADO')
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/não é válido/)
    await user.clear(screen.getByRole('textbox', { name: 'Código das Finanças' }))
    await user.type(screen.getByRole('textbox', { name: 'Código das Finanças' }), codigo)
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByText('Partilhadas neste computador.')).toBeInTheDocument()
  })
})

describe('estatísticas', () => {
  const d = (id: string, data: string, c: number, categoria: string | null, comerciante = id): Movimento => ({ id, data, descricao: '', comerciante, centimos: c, categoria, origem: categoria ? 'manual' : null })
  const estado: EstadoFinancas = {
    regras: {},
    extra: [],
    movimentos: [
      d('a', '2026-08-02', -1000, 'Casa', 'Loja A'),
      d('b', '2026-09-02', -3000, 'Casa', 'Loja A'),
      d('c', '2026-09-03', -1000, 'Lazer', 'Loja B'),
      d('e', '2026-10-03', -9000, 'Casa', 'Loja A'),
      d('f', '2026-10-04', -500, null, 'Loja C'),
      d('g', '2026-10-05', -7000, 'Transferência interna', 'Eu'),
      d('r', '2026-10-06', 100000, 'Rendimento', 'Patrão'),
      d('x', '2025-12-01', -4000, 'Casa', 'Loja A'),
      d('h', '2026-11-02', -50000, 'Casa', 'Loja A'),
    ],
  }

  it('resume médias, taxa, melhor e pior mês', () => {
    const m = (mes: string, entradas: number, despesas: number) => ({ mes, entradas, despesas, diferenca: entradas - despesas, poupanca: 0 })
    const r = resumoPeriodo([m('2026-01', 1000, 500), m('2026-02', 1000, 900)])
    expect(r).toMatchObject({ meses: 2, mediaEntradas: 1000, mediaDespesas: 700, diferenca: 600, taxa: 30 })
    expect(r.melhor?.mes).toBe('2026-01')
    expect(r.pior?.mes).toBe('2026-02')
    expect(resumoPeriodo([])).toMatchObject({ meses: 0, taxa: 0, melhor: null, pior: null })
  })

  it('soma categorias do ano, sem transferências internas nem entradas', () => {
    const c = despesasPorCategoria(estado, '2026')
    expect(c[0]).toMatchObject({ categoria: 'Casa', centimos: 63000 })
    expect(c.map((x) => x.categoria)).not.toContain('Transferência interna')
    expect(c.map((x) => x.categoria)).not.toContain('Rendimento')
    expect(Math.round(c.reduce((s, x) => s + x.pct, 0))).toBe(100)
    expect(despesasPorCategoria(estado, '2025')).toHaveLength(1)
    expect(despesasPorCategoria(estado, null)[0].centimos).toBe(67000)
  })

  it('mostra a categoria mês a mês, com zero onde não houve', () => {
    expect(categoriaPorMes(estado, 'Lazer', '2026').map((m) => m.centimos)).toEqual([0, 1000, 0, 0])
  })

  it('ordena comerciantes e ignora transferências', () => {
    const c = maioresComerciantes(estado, '2026')
    expect(c[0]).toEqual({ nome: 'Loja A', centimos: 63000, vezes: 4 })
    expect(c.map((x) => x.nome)).not.toContain('Eu')
    expect(maioresComerciantes(estado, '2026', 1)).toHaveLength(1)
  })

  it('compara o último mês completo, não o mês em curso', () => {
    const r = categoriasQueSubiram(estado, '2026', '2026-11-06')
    expect(r?.mes).toBe('2026-10')
    expect(r?.linhas[0]).toEqual({ categoria: 'Casa', centimos: 9000, media: 2000, diferenca: 7000 })
    expect(r?.linhas.map((l) => l.categoria)).not.toContain('Lazer')
    expect(categoriasQueSubiram(estado, '2025', '2026-11-06')).toBeNull()
  })

  it('monta a tabela por categoria e mês, com totais', () => {
    const m = matrizCategorias(estado, '2026', 'despesa')
    expect(m.meses).toEqual(['2026-08', '2026-09', '2026-10', '2026-11'])
    const casa = m.linhas[0]
    expect(casa).toEqual({ categoria: 'Casa', porMes: [1000, 3000, 9000, 50000], total: 63000, media: 15750 })
    expect(m.linhas.find((l) => l.categoria === 'Lazer')?.porMes).toEqual([0, 1000, 0, 0])
    expect(m.linhas.map((l) => l.categoria)).not.toContain('Transferência interna')
    expect(m.total).toBe(m.linhas.reduce((s, l) => s + l.total, 0))
    expect(m.totais.reduce((s, v) => s + v, 0)).toBe(m.total)
    expect(matrizCategorias(estado, '2026', 'entrada').linhas[0]).toMatchObject({ categoria: 'Rendimento', total: 100000 })
  })

  it('lista os movimentos de uma categoria, os mais recentes primeiro', () => {
    expect(movimentosDaCategoria(estado, 'Casa', '2026', 'despesa').map((m) => m.id)).toEqual(['h', 'e', 'b', 'a'])
    expect(movimentosDaCategoria(estado, 'Casa', null, 'despesa')).toHaveLength(5)
    const sem = matrizCategorias(estado, '2026', 'despesa').linhas.find((l) => l.total === 500)!
    expect(movimentosDaCategoria(estado, sem.categoria, '2026', 'despesa').map((m) => m.id)).toEqual(['f'])
  })

  it('no ecrã: troca entradas e despesas e abre os movimentos', async () => {
    render(<EstatisticasFinancas estado={estado} orc={ORCAMENTO_VAZIO} hoje="2026-11-06" />)
    const user = userEvent.setup()
    const seccao = within(screen.getByRole('heading', { name: 'Por categoria' }).closest('details') as HTMLElement)
    await user.click(seccao.getByRole('button', { name: 'Lazer' }))
    expect(seccao.getByRole('heading', { name: 'Lazer: 1 movimento' })).toBeInTheDocument()
    expect(seccao.getByText('Loja B')).toBeInTheDocument()
    await user.click(seccao.getByRole('button', { name: 'Lazer' }))
    expect(seccao.queryByText('Loja B')).toBeNull()
    await user.click(seccao.getByRole('button', { name: 'Entradas' }))
    expect(seccao.getByRole('button', { name: 'Rendimento' })).toBeInTheDocument()
    expect(seccao.queryByRole('button', { name: 'Lazer' })).toBeNull()
  })

  it('no ecrã: muda o ano e abre outra categoria', async () => {
    render(<EstatisticasFinancas estado={estado} orc={ORCAMENTO_VAZIO} hoje="2026-11-06" />)
    const user = userEvent.setup()
    expect(screen.getByRole('button', { name: '2026' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: 'Casa, mês a mês' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Lazer.*%/ }))
    expect(screen.getByRole('heading', { name: 'Lazer, mês a mês' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '2025' }))
    expect(screen.getByRole('heading', { name: 'Casa, mês a mês' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Lazer.*%/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Tudo' }))
    expect(screen.getByRole('button', { name: /^Lazer.*%/ })).toBeInTheDocument()
  })

  it('sem dados, explica', () => {
    render(<EstatisticasFinancas estado={{ movimentos: [], regras: {}, extra: [] }} orc={ORCAMENTO_VAZIO} hoje="2026-11-06" />)
    expect(screen.getByText(/Ainda não há dados/)).toBeInTheDocument()
  })
})

describe('alterar os valores dos objetivos', () => {
  const montar = () => {
    const base = { ...ORCAMENTO_VAZIO, historico: [{ mes: '2026-10', entradas: 500000, despesas: 100000, poupanca: 320000 }], objetivos: [{ ...obj('Férias', 1000000, 50), meses: { '2026-10': 111100 } }] }
    function Com() {
      const [orc, setOrc] = useState<Orcamento>(base)
      return <OrcamentoView parte="objetivos" estado={{ movimentos: [], regras: {}, extra: [] }} orc={orc} hoje="2026-11-06" onMudar={setOrc} />
    }
    render(<Com />)
    return userEvent.setup()
  }
  const escrever = async (user: ReturnType<typeof userEvent.setup>, nome: string, valor: string) => {
    const c = screen.getByRole('textbox', { name: nome })
    await user.clear(c)
    await user.type(c, `${valor}{Enter}`)
  }

  it('o guardado muda ao escrever, mesmo com valores vindos da folha', async () => {
    const user = montar()
    expect(screen.getByRole('textbox', { name: 'Guardado em Férias' })).toHaveValue('1111')
    await escrever(user, 'Guardado em Férias', '2000')
    expect(screen.getByRole('textbox', { name: 'Guardado em Férias' })).toHaveValue('2000')
    expect(document.querySelector('.valor-objetivo')?.textContent).toMatch(/^2000,00/)
  })

  it('o Enter grava, e aceita pontos de milhares', async () => {
    const user = montar()
    await escrever(user, 'Objetivo de Férias', '12.500,50')
    expect(screen.getByRole('textbox', { name: 'Objetivo de Férias' })).toHaveValue('12500,5')
    await escrever(user, 'Objetivo de Férias', '3.000')
    expect(screen.getByRole('textbox', { name: 'Objetivo de Férias' })).toHaveValue('3000')
  })

  it('cada mês corrige-se na tabela e o total acompanha', async () => {
    const user = montar()
    await user.click(screen.getByRole('button', { name: 'Guardado no mês' }))
    const nome = screen.getAllByRole('textbox').map((c) => c.getAttribute('aria-label')).find((n) => n?.startsWith('Férias em'))!
    await escrever(user, nome, '500')
    expect(screen.getByRole('textbox', { name: 'Guardado em Férias' })).toHaveValue('500')
  })

  it('um valor inválido volta ao anterior', async () => {
    const user = montar()
    await escrever(user, 'Objetivo de Férias', 'abc')
    expect(screen.getByRole('textbox', { name: 'Objetivo de Férias' })).toHaveValue('10000')
  })

  it('num mês do extrato, o valor escrito à mão também conta', () => {
    const meses = [{ mes: '2026-11', entradas: 100000, despesas: 0, diferenca: 100000, poupanca: 80000, origem: 'extrato' as const }]
    const o = { ...obj('A', 1000000, 50), meses: { '2026-11': 12300 } }
    expect(estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [o] }, meses)[0].guardado).toBe(12300)
  })
})

describe('Certificados de Aforro', () => {
  it('prémios de permanência da Série F', () => {
    expect([1, 2, 5, 6, 9, 10, 11, 12, 13, 14, 15].map(premioDoAno)).toEqual([0, 0.25, 0.25, 0.5, 0.5, 1, 1, 1.5, 1.5, 1.75, 1.75])
    expect([limitarTaxaBase(3), limitarTaxaBase(-1), limitarTaxaBase(2.2)]).toEqual([2.5, 0, 2.2])
  })

  it('só conta trimestres completos e desconta 28 % de IRS', () => {
    const s = { data: '2026-01-15', valor: 100000 }
    expect(valorEm(s, '2026-01-14', 2.5)).toBe(0)
    expect(valorEm(s, '2026-04-14', 2.5)).toBe(100000)
    // 1000 € × 2,5 % / 4 = 6,25 € brutos; 4,50 € líquidos
    expect(valorEm(s, '2026-04-15', 2.5)).toBe(100450)
    expect(valorEm(s, '2026-07-15', 2.5)).toBe(100902)
  })

  it('os juros capitalizam e os prémios entram do 2.º ano em diante', () => {
    const s = { data: '2026-01-01', valor: 1000000 }
    const umAno = valorEm(s, '2027-01-01', 2.5)
    const quintoTrimestre = valorEm(s, '2027-04-01', 2.5) - umAno
    expect(quintoTrimestre).toBe(Math.round((umAno * 0.0275 / 4) * 0.72))
  })

  it('para ao fim de 15 anos', () => {
    const s = { data: '2026-01-01', valor: 100000 }
    expect(valorEm(s, '2041-01-01', 2.5)).toBe(valorEm(s, '2050-01-01', 2.5))
    expect(proximoVencimento(s, '2041-01-01')).toBeNull()
    expect(proximoVencimento(s, '2026-02-01')).toEqual({ data: '2026-04-01', ano: 1 })
    expect(proximoVencimento(s, '2027-01-01')).toEqual({ data: '2027-04-01', ano: 2 })
  })

  it('dia que não existe no mês vence no dia 1 do mês seguinte', () => {
    expect(proximoVencimento({ data: '2026-11-30' }, '2026-12-01')?.data).toBe('2027-03-01')
    expect(proximoVencimento({ data: '2026-05-31' }, '2026-06-01')?.data).toBe('2026-08-31')
  })

  it('o juro de um dia que não existe chega no dia 1 do mês seguinte', () => {
    const s = { data: '2026-11-30', valor: 100000 }
    expect(valorEm(s, '2027-02-28', 2.5)).toBe(100000)
    expect(valorEm(s, '2027-03-01', 2.5)).toBe(100450)
    expect(valorEm(s, '2027-05-29', 2.5)).toBe(100450)
    expect(valorEm(s, '2027-05-30', 2.5)).toBe(100902)
  })

  it('os vencimentos contados batem com as datas, em qualquer dia', () => {
    for (const data of ['2024-01-31', '2024-02-29', '2025-08-31', '2026-03-15', '2026-12-30']) {
      let d = data
      let vistos = 0
      for (let i = 0; i < 12; i += 1) {
        const p = proximoVencimento({ data }, d)!
        expect(valorEm({ data, valor: 1000000 }, p.data, 2.5)).toBeGreaterThan(valorEm({ data, valor: 1000000 }, d, 2.5))
        d = p.data
        vistos += 1
      }
      expect(vistos).toBe(12)
    }
  })

  it('a estimativa soma reforços, cada um com o seu prazo', () => {
    const l = projetar({ subscricoes: [{ id: 'a', data: '2026-01-01', valor: 100000 }], reforcoMensal: 10000, anos: 2, taxaBase: 2.5 }, '2026-11-06')
    expect(l.map((x) => x.ano)).toEqual([0, 1, 2])
    expect(l[0].capital).toBe(100000)
    expect(l[1].capital).toBe(100000 + 12 * 10000)
    expect(l[2].capital).toBe(100000 + 24 * 10000)
    expect(l[2].juros).toBeGreaterThan(l[1].juros)
    expect(l[2].juros).toBeLessThan(l[2].capital * 0.05)
  })

  it('diz quando chega ao alvo, ou que não chega', () => {
    expect(dataParaAlvo(100000, 0, 50000, 2.5, '2026-11-06')).toBe('2026-11-06')
    const d = dataParaAlvo(0, 10000, 120000, 2.5, '2026-11-06')!
    expect(d >= '2027-10-01' && d <= '2027-12-01').toBe(true)
    expect(dataParaAlvo(0, 0, 50000, 2.5, '2026-11-06')).toBeNull()
  })

  it('avisa dos limites e valida o que lê', () => {
    expect(avisosConta([{ id: 'a', data: '2026-01-01', valor: 5000 }], '2026-11-06').join()).toMatch(/100 unidades/)
    expect(avisosConta([{ id: 'a', data: '2026-01-01', valor: 500 }, { id: 'b', data: '2026-01-01', valor: 20000 }], '2026-11-06').join()).toMatch(/10 unidades/)
    expect(avisosConta([{ id: 'a', data: '2026-01-01', valor: 20000 }], '2026-11-06')).toEqual([])
    expect(normalizarCertificados({ taxaBase: 9, anos: 999, subscricoes: [{ id: 'a', data: 'x', valor: 1 }, { id: 'b', data: '2026-01-01', valor: 100 }] })).toEqual({ taxaBase: 2.5, anos: 40, reforcoMensal: 0, subscricoes: [{ id: 'b', data: '2026-01-01', valor: 100 }] })
    expect(normalizarOrcamento({ certificados: { subscricoes: [] } })?.certificados?.taxaBase).toBe(2.5)
  })

  it('o valor nos Investimentos segue as subscrições; sem elas não mexe', () => {
    const ca = { id: 'c', nome: 'Certificados', ticker: '', pctObjetivo: 0, qtd: 1, preco: 5000, precoData: '', foraDaCarteira: true }
    const outra = { id: 'x', nome: 'X', ticker: 'X', pctObjetivo: 100, qtd: 1, preco: 900, precoData: '' }
    const base = { ...ORCAMENTO_VAZIO, investimentos: [ca, outra] }
    expect(aplicarCertificados(base, '2026-11-06')).toBe(base)
    const certificados: Certificados = { taxaBase: 2.5, reforcoMensal: 0, anos: 5, subscricoes: [{ id: 's', data: '2026-10-01', valor: 20000 }] }
    const r = aplicarCertificados({ ...base, certificados }, '2026-11-06')
    expect(r.investimentos[0]).toMatchObject({ qtd: 1, preco: 20000 })
    expect(r.investimentos[1].preco).toBe(900)
  })

  it('no ecrã: acrescenta uma subscrição e faz a estimativa', async () => {
    function Com() {
      const [orc, setOrc] = useState<Orcamento>({ ...ORCAMENTO_VAZIO, objetivos: [obj('Férias', 200000, 100)] })
      return <CertificadosPage estado={{ movimentos: [], regras: {}, extra: [] }} orc={orc} hoje="2026-11-06" onMudar={setOrc} />
    }
    render(<Com />)
    const user = userEvent.setup()
    expect(screen.getByText(/Acrescenta uma subscrição ou um reforço/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Valor (€)'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Acrescentar subscrição' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/valor subscrito/)
    await user.clear(screen.getByLabelText('Valor (€)'))
    await user.type(screen.getByLabelText('Valor (€)'), '500')
    await user.click(screen.getByRole('button', { name: 'Acrescentar subscrição' }))
    expect(screen.getByRole('button', { name: 'Apagar subscrição de 06/11/2026' })).toBeInTheDocument()
    const reforco = screen.getByLabelText('Reforço por mês (€)')
    await user.clear(reforco)
    await user.type(reforco, '100{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent(/Daqui a 10 anos/)
    expect(screen.getByRole('img', { name: /Valor estimado ao fim de 10 anos/ })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Férias/ })).toHaveTextContent(/100,00/)
  })
})

describe('estimativa dos investimentos', () => {
  it('compõe por mês e soma reforços', () => {
    const l = estimarCarteira(100000, { reforcoMensal: 0, anos: 1, retornos: [0, 10, 20] })
    expect(l[1].valores).toEqual([100000, 110000, 120000])
    const r = estimarCarteira(0, { reforcoMensal: 10000, anos: 2, retornos: [0, 0, 0] })
    expect(r[2]).toEqual({ ano: 2, investido: 240000, valores: [240000, 240000, 240000] })
  })
  it('o imposto só incide sobre o ganho', () => {
    expect(depoisDeImposto(150000, 100000)).toBe(136000)
    expect(depoisDeImposto(90000, 100000)).toBe(90000)
  })
  it('as secções podem fechar-se e lembram-se', async () => {
    const orc = { ...ORCAMENTO_VAZIO, investimentos: [{ id: 'i', nome: 'X', ticker: '', pctObjetivo: 100, qtd: 1, preco: 1000, precoData: '' }] }
    const { container, unmount } = render(<OrcamentoView parte="investimentos" estado={ESTADO} orc={orc} hoje="2026-11-06" onMudar={vi.fn()} />)
    const seccao = () => [...container.querySelectorAll('details')].find((d) => d.textContent?.startsWith('Posições'))!
    expect(screen.getByRole('heading', { name: 'Estimativa para o futuro' })).toBeInTheDocument()
    expect(seccao().open).toBe(true)
    seccao().open = false
    seccao().dispatchEvent(new Event('toggle'))
    await waitFor(() => expect(window.localStorage.getItem('dv2:seccao:inv-posicoes')).toBe('0'))
    unmount()
    const novo = render(<OrcamentoView parte="investimentos" estado={ESTADO} orc={orc} hoje="2026-11-06" onMudar={vi.fn()} />)
    expect([...novo.container.querySelectorAll('details')].find((d) => d.textContent?.startsWith('Posições'))!.open).toBe(false)
    window.localStorage.removeItem('dv2:seccao:inv-posicoes')
  })
  it('o nome de um objetivo muda', async () => {
    function Com() {
      const [o, setO] = useState<Orcamento>({ ...ORCAMENTO_VAZIO, objetivos: [obj('Férias', 100000, 100)] })
      return <OrcamentoView parte="objetivos" estado={{ movimentos: [], regras: {}, extra: [] }} orc={o} hoje="2026-11-06" onMudar={setO} />
    }
    render(<Com />)
    const user = userEvent.setup()
    const c = screen.getByRole('textbox', { name: 'Nome do objetivo Férias' })
    await user.clear(c)
    await user.type(c, 'Viagem{Enter}')
    expect(screen.getByRole('heading', { name: 'Viagem' })).toBeInTheDocument()
  })
})

describe('crescimento histórico', () => {
  const serie = (inicio: number, meses: number, porAno: number) => Array.from({ length: meses + 1 }, (_, i) => {
    const d = new Date(2026 - Math.ceil(meses / 12), 10 - (Math.ceil(meses / 12) * 12 - meses) * -1 + i, 1)
    return { mes: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, valor: inicio * Math.pow(1 + porAno / 100, i / 12) }
  })

  it('lê a tabela, com milhares, euros e dólares', () => {
    const html = '<script>November 2000 $9 $9</script><p>Monthly</p><table><tr><th>Date</th><th>Adjusted price</th><th>Real price</th></tr><tr><td>November 2026</td><td>$1,263.27</td><td>$263.27</td></tr><tr><td>October 2026</td><td>€240.35</td><td>€240.35</td></tr><tr><td>May 1997</td><td>$0.08</td><td>$18</td></tr></table>'
    expect(lerHistoricoDaPagina(html)).toEqual([{ mes: '1997-05', valor: 0.08 }, { mes: '2026-10', valor: 240.35 }, { mes: '2026-11', valor: 1263.27 }])
    expect(lerHistoricoDaPagina('<p>Nada</p>')).toEqual([])
  })

  it('calcula a média anual e só com o período completo', () => {
    const s = serie(100, 120, 10)
    expect(crescimentoAnual(s, 10)).toBeCloseTo(10, 5)
    expect(crescimentoAnual(s, 5)).toBeCloseTo(10, 5)
    expect(crescimentoAnual(s, null)).toBeCloseTo(10, 5)
    expect(crescimentoAnual(serie(100, 24, 10), 5)).toBeNull()
    expect(crescimentoAnual(serie(100, 6, 10), null)).toBeNull()
  })

  it('exclui pouco histórico e dados duvidosos, mas mostra o que puder', () => {
    expect(resumirAcao(serie(100, 120, 10))).toMatchObject({ suspeito: false, anosCenario: 10 })
    expect(resumirAcao(serie(100, 120, 10))?.cenario).toBeCloseTo(10, 5)
    const curta = resumirAcao(serie(100, 24, 10))
    expect(curta?.cenario).toBeNull()
    expect(curta?.a1).toBeCloseTo(10, 5)
    const comErro = serie(100, 120, 10)
    comErro[60] = { ...comErro[60], valor: comErro[60].valor * 50 }
    const r = resumirAcao(comErro)
    expect(r).toMatchObject({ suspeito: true, cenario: null, inicio: null, a10: null })
    expect(r?.a1).toBeCloseTo(10, 5)
    const antigo = [{ mes: '1997-01', valor: 1000000 }, { mes: '1997-02', valor: 1 }, ...serie(100, 120, 10)]
    expect(resumirAcao(antigo)).toMatchObject({ inicio: null, suspeito: false })
    expect(resumirAcao(antigo)?.cenario).toBeCloseTo(10, 5)
  })

  it('escolhe o símbolo de cada bolsa', () => {
    expect(simbolosDigrin({ ticker: 'AMZN', simbolo: 'AMZN:NASDAQ' })).toEqual(['AMZN'])
    expect(simbolosDigrin({ ticker: 'VWCE', simbolo: 'VWCE:AMS' })).toEqual(['VWCE.DE', 'VWCE.AS'])
    expect(simbolosDigrin({ ticker: 'XPTO' })).toEqual(['XPTO', 'XPTO.DE'])
    expect(simbolosDigrin({ ticker: '' })).toEqual([])
  })

  it('uma ação que falha não impede as outras', async () => {
    const inv = (ticker: string) => ({ id: ticker, nome: ticker, ticker, pctObjetivo: 0, qtd: 1, preco: 1, precoData: '' })
    const pagina = 'Adjusted price November 2026 $200 $200 November 2024 $100 $100 October 2024 $99 $99'
    const r = await lerHistoricos([inv('MAU'), inv('BOM')], async (s) => { if (s.startsWith('MAU')) throw new Error('falhou'); return pagina })
    expect(r.falhas).toEqual(['MAU'])
    expect(Object.keys(r.porTicker)).toEqual(['BOM'])
  })

  const resumo = (cenario: number | null) => ({ desde: '2010-01', inicio: 1, a10: 1, a5: 1, a1: 1, cenario, suspeito: false, anosCenario: 10 })
  it('a média pesa pelo valor e diz o que ficou de fora', () => {
    const h = { mes: '2026-11', lidoEm: '2026-11-06', porTicker: { A: resumo(10), B: resumo(20), C: resumo(null) } }
    const m = mediaDaCarteira([{ ticker: 'A', total: 300 }, { ticker: 'B', total: 100 }, { ticker: 'C', total: 100 }, { ticker: '', total: 900, foraDaCarteira: true }], h)
    expect(m?.pct).toBeCloseTo(12.5, 5)
    expect(m?.excluidas).toEqual(['C'])
    expect(m?.cobertura).toBeCloseTo(80, 5)
    expect(mediaDaCarteira([{ ticker: 'C', total: 100 }], h)).toBeNull()
    expect(mediaDaCarteira([], undefined)).toBeNull()
  })

  it('o cenário médio segue a média até escreveres outro', () => {
    expect(retornosDaMedia(12.34)).toEqual([9.3, 12.3, 15.3])
    const orc = { ...ORCAMENTO_VAZIO, historicoAcoes: { mes: '2026-11', lidoEm: '2026-11-06', porTicker: { A: resumo(10) } }, investimentos: [{ id: 'i', nome: 'A', ticker: 'A', pctObjetivo: 100, qtd: 1, preco: 100000, precoData: '', cotacaoEm: '2026-11-06' }] }
    const { unmount } = render(<OrcamentoView parte="investimentos" estado={ESTADO} orc={orc} hoje="2026-11-06" onMudar={vi.fn()} />)
    expect(screen.getByLabelText('Cenário médio (% ao ano)')).toHaveValue('10')
    expect(screen.getByText(/Média pesada da carteira: \+10% ao ano/)).toBeInTheDocument()
    unmount()
    render(<OrcamentoView parte="investimentos" estado={ESTADO} orc={{ ...orc, estimativa: { reforcoMensal: 0, anos: 5, retornos: [1, 2, 3] } }} hoje="2026-11-06" onMudar={vi.fn()} />)
    expect(screen.getByLabelText('Cenário médio (% ao ano)')).toHaveValue('2')
  })
})
