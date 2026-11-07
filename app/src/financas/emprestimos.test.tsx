import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { EmprestimosPage } from './EmprestimosPage'
import { LinhasObjetivos, OrcamentoView } from './OrcamentoView'
import { ordenarEmprestimos, prazosProximos, situacaoPrazo, totaisEmprestimos, validarPagamento } from './emprestimos'
import { ESTADO_VAZIO } from './movimentos'
import { ORCAMENTO_VAZIO, adicionarParcela, alvoDe, comParcelas, estadoObjetivos, manterDaApp, normalizarOrcamento, type Cobranca, type Objetivo, type Orcamento } from './orcamento'
import { juntarFinancas } from './sincroFinancas'

afterEach(cleanup)
const HOJE = '2026-11-07'
const emp = (p: Partial<Cobranca> = {}): Cobranca => ({ id: 'a', nome: 'Rui', valor: 10000, pagamentos: [], ...p })
const obj = (p: Partial<Objetivo> = {}): Objetivo => ({ id: 'o', nome: 'Casamento', alvo: 0, pct: 0, inicial: 0, ...p })
let n = 0
const id = () => `n${(n += 1)}`

describe('linhas dos objetivos', () => {
  it('o total é a soma das linhas e entra nas contas do objetivo', () => {
    const o = comParcelas(obj({ inicial: 5000 }), [{ id: '1', nome: 'Quinta', valor: 15000 }, { id: '2', nome: 'Fotógrafo', valor: 5000 }])
    expect(o.alvo).toBe(20000)
    const [e] = estadoObjetivos({ ...ORCAMENTO_VAZIO, objetivos: [o] }, [])
    expect(e).toMatchObject({ alvo: 20000, guardado: 5000, falta: 15000, progresso: 0.25 })
  })

  it('a soma manda, mesmo que o valor guardado esteja desatualizado', () => {
    expect(alvoDe(obj({ alvo: 1, parcelas: [{ id: '1', nome: 'x', valor: 300 }] }))).toBe(300)
    expect(alvoDe(obj({ alvo: 700 }))).toBe(700)
  })

  it('detalhar um objetivo com valor não faz cair o total', () => {
    const o = adicionarParcela(obj({ alvo: 20000 }), 'Quinta', 5000, id)
    expect(o.parcelas?.map((p) => [p.nome, p.valor])).toEqual([['Quinta', 5000], ['Por detalhar', 15000]])
    expect(o.alvo).toBe(20000)
  })

  it('as linhas seguintes somam ao total', () => {
    const o = adicionarParcela(adicionarParcela(obj(), 'Quinta', 5000, id), 'Flores', 1000, id)
    expect(o.alvo).toBe(6000)
    expect(o.parcelas).toHaveLength(2)
  })

  it('sem linhas, o último total continua a ser o valor do objetivo', () => {
    const o = comParcelas(obj({ alvo: 6000, parcelas: [{ id: '1', nome: 'x', valor: 6000 }] }), [])
    expect(o).not.toHaveProperty('parcelas')
    expect(o.alvo).toBe(6000)
  })

  it('sobrevivem a gravar e voltar a abrir', () => {
    const orc = { ...ORCAMENTO_VAZIO, objetivos: [comParcelas(obj(), [{ id: '1', nome: 'x', valor: 300 }])], cobrancas: [emp({ sentido: 'devo', prazo: HOJE, notas: 'carro' })] }
    expect(normalizarOrcamento(JSON.parse(JSON.stringify(orc)))).toMatchObject({ objetivos: [{ alvo: 300, parcelas: [{ nome: 'x', valor: 300 }] }], cobrancas: [{ sentido: 'devo', prazo: HOJE, notas: 'carro' }] })
    expect(normalizarOrcamento({ cobrancas: [emp({ prazo: 'amanhã' })] })?.cobrancas[0]).not.toHaveProperty('prazo')
  })

  it('os dois computadores não perdem empréstimos nem linhas', () => {
    const orc = (o: Partial<Orcamento>) => ({ ...ESTADO_VAZIO, orcamento: { ...ORCAMENTO_VAZIO, ...o } })
    const base = orc({ objetivos: [obj()] })
    const local = orc({ objetivos: [comParcelas(obj(), [{ id: '1', nome: 'x', valor: 300 }])] })
    const remota = orc({ objetivos: [obj()], cobrancas: [emp()] })
    const junto = juntarFinancas(base, local, remota)
    expect(junto.orcamento?.objetivos[0].alvo).toBe(300)
    expect(junto.orcamento?.cobrancas).toHaveLength(1)
  })

  it('importar a folha mantém o que só existe na app', () => {
    const anterior: Orcamento = { ...ORCAMENTO_VAZIO, objetivos: [comParcelas(obj(), [{ id: '1', nome: 'x', valor: 300 }])], cobrancas: [emp({ nome: 'Mãe', prazo: HOJE }), emp({ id: 'b', nome: 'Rui' })] }
    const novo: Orcamento = { ...ORCAMENTO_VAZIO, objetivos: [obj({ id: 'novo', alvo: 999 }), obj({ id: 'f', nome: 'Férias', alvo: 50 })], cobrancas: [emp({ id: 'c', nome: 'mãe', valor: 500 })] }
    const r = manterDaApp(anterior, novo)
    expect(r.objetivos[0]).toMatchObject({ id: 'novo', alvo: 300, parcelas: [{ nome: 'x' }] })
    expect(r.objetivos[1]).toMatchObject({ alvo: 50 })
    expect(r.cobrancas.map((c) => [c.nome, c.valor, c.prazo])).toEqual([['mãe', 500, HOJE], ['Rui', 10000, undefined]])
  })

  it('no ecrã, adicionar e mudar linhas altera o total', async () => {
    function Ecra() {
      const [orc, setOrc] = useState<Orcamento>({ ...ORCAMENTO_VAZIO, objetivos: [obj()] })
      return <><LinhasObjetivos orc={orc} onMudar={setOrc} /><OrcamentoView parte="objetivos" estado={ESTADO_VAZIO} orc={orc} hoje={HOJE} onMudar={setOrc} /></>
    }
    render(<Ecra />)
    const total = () => (screen.getByRole('textbox', { name: 'Objetivo de Casamento, soma das linhas' }) as HTMLInputElement).value.replace(/\s/g, '')
    const nova = async (nome: string, valor: string) => {
      await userEvent.type(screen.getByRole('textbox', { name: 'Nova linha de Casamento' }), nome)
      await userEvent.type(screen.getByRole('textbox', { name: 'Valor da nova linha de Casamento' }), `${valor}{Enter}`)
    }
    await nova('Quinta', '5000')
    await nova('Flores', '500,50')
    expect(total()).toBe('5500,50€')
    const campo = screen.getByRole('textbox', { name: 'Valor de Flores em Casamento' })
    await userEvent.clear(campo)
    await userEvent.type(campo, '1000{Enter}')
    expect(total()).toBe('6000,00€')
    await userEvent.click(screen.getByRole('button', { name: 'Apagar linha Quinta de Casamento' }))
    expect(total()).toBe('1000,00€')
    expect(screen.getByText('Dividido em 1 linha: vê a aba Linhas.')).toBeInTheDocument()
  })
})

describe('prazos dos empréstimos', () => {
  it('classifica o prazo', () => {
    expect(situacaoPrazo(emp(), HOJE)).toMatchObject({ estado: 'semPrazo' })
    expect(situacaoPrazo(emp({ prazo: '2026-11-06' }), HOJE)).toMatchObject({ estado: 'atrasado', texto: 'Atrasado 1 dia' })
    expect(situacaoPrazo(emp({ prazo: HOJE }), HOJE)).toMatchObject({ estado: 'hoje' })
    expect(situacaoPrazo(emp({ prazo: '2026-11-14' }), HOJE)).toMatchObject({ estado: 'breve', dias: 7 })
    expect(situacaoPrazo(emp({ prazo: '2026-11-15' }), HOJE)).toMatchObject({ estado: 'normal', dias: 8 })
    expect(situacaoPrazo(emp({ prazo: '2026-01-01', pagamentos: [{ valor: 10000, data: HOJE }] }), HOJE)).toMatchObject({ estado: 'pago' })
  })

  it('conta certo na mudança de hora', () => {
    expect(situacaoPrazo(emp({ prazo: '2026-10-26' }), '2026-10-24').dias).toBe(2)
  })

  it('soma separado o que há a receber e a pagar, com pagamentos parciais', () => {
    const l = [emp({ pagamentos: [{ valor: 2500, data: HOJE }] }), emp({ id: 'b', sentido: 'devo', valor: 4000, prazo: '2026-01-01' })]
    expect(totaisEmprestimos(l, HOJE)).toEqual({ aReceber: 7500, aPagar: 4000, atrasados: 1 })
    expect(prazosProximos(l, HOJE)).toBe(1)
  })

  it('o mais urgente vem primeiro e os pagos no fim', () => {
    const l = [emp({ id: 'pago', pagamentos: [{ valor: 10000, data: HOJE }] }), emp({ id: 'sem' }), emp({ id: 'tarde', prazo: '2027-01-01' }), emp({ id: 'cedo', prazo: '2026-11-08' })]
    expect(ordenarEmprestimos(l, HOJE).map((c) => c.id)).toEqual(['cedo', 'tarde', 'sem', 'pago'])
  })

  it('não aceita pagar mais do que falta', () => {
    expect(validarPagamento(emp(), null)).toBe('Escreve o valor.')
    expect(validarPagamento(emp(), 100.01)).toContain('maior')
    expect(validarPagamento(emp(), 100)).toBeNull()
  })

  it('no ecrã, cria, regista um pagamento e anula o apagar', async () => {
    function Ecra() {
      const [orc, setOrc] = useState<Orcamento>(ORCAMENTO_VAZIO)
      return <EmprestimosPage orc={orc} hoje={HOJE} onMudar={setOrc} />
    }
    render(<Ecra />)
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escreve o nome')
    await userEvent.type(screen.getByRole('textbox', { name: 'Pessoa' }), 'Rui')
    await userEvent.type(screen.getByRole('textbox', { name: 'Valor (€)' }), '200')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(screen.getByRole('heading', { name: 'A receber de Rui' })).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: 'Pagamento de Rui' }), '50{Enter}')
    expect(screen.getAllByText(/^150,00/).length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: /Apagar pagamento de 50,00/ }))
    expect(screen.getAllByText(/200,00/).length).toBeGreaterThan(0)
    await userEvent.click(screen.getByText('Editar'))
    await userEvent.click(screen.getByRole('button', { name: 'Apagar empréstimo' }))
    expect(screen.queryByRole('heading', { name: 'A receber de Rui' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Anular' }))
    expect(screen.getByRole('heading', { name: 'A receber de Rui' })).toBeInTheDocument()
  })

  it('os dados antigos da folha aparecem como a receber, com a data no formato original', () => {
    render(<EmprestimosPage orc={{ ...ORCAMENTO_VAZIO, cobrancas: [emp({ nome: 'Mãe', pagamentos: [{ valor: 1500, data: '14/04' }] })] }} hoje={HOJE} onMudar={() => {}} />)
    expect(screen.getByRole('heading', { name: 'A receber de Mãe' })).toBeInTheDocument()
    expect(screen.getByText('14/04')).toBeInTheDocument()
  })
})
