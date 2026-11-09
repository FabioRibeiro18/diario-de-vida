import { describe, expect, it } from 'vitest'
import { analisarGastos, detetarRecorrentes } from './analise'
import { ESTADO_VAZIO, type EstadoFinancas, type Movimento } from './movimentos'

let n = 0
const mov = (data: string, comerciante: string, euros: number, categoria: string | null = 'Lazer'): Movimento => ({ id: String((n += 1)), data, descricao: comerciante, comerciante, centimos: Math.round(euros * 100), categoria, origem: 'regra' })
const estado = (movimentos: Movimento[]): EstadoFinancas => ({ ...ESTADO_VAZIO, movimentos })

describe('previsão do mês', () => {
  it('sem movimentos não há análise', () => {
    expect(analisarGastos(ESTADO_VAZIO, '2026-11-06')).toBeNull()
  })

  it('a renda paga no dia 1 não dispara a previsão', () => {
    const r = analisarGastos(estado([
      mov('2026-09-01', 'Senhorio', -500, 'Renda/hipoteca'), mov('2026-09-20', 'Loja', -500),
      mov('2026-10-01', 'Senhorio', -500, 'Renda/hipoteca'), mov('2026-10-20', 'Loja', -500),
      mov('2026-11-02', 'Senhorio', -500, 'Renda/hipoteca'),
    ]), '2026-11-06')!
    expect(r.completo).toBe(false)
    expect(r.ateDia).toBe(2)
    expect(r.previsao).toBe(100000)
  })

  it('um gasto fora do normal conta uma vez e não inflaciona o resto do mês', () => {
    const r = analisarGastos(estado([
      mov('2026-09-01', 'Senhorio', -500, 'Renda/hipoteca'), mov('2026-09-20', 'Loja', -500),
      mov('2026-10-01', 'Senhorio', -500, 'Renda/hipoteca'), mov('2026-10-20', 'Loja', -500),
      mov('2026-11-02', 'Senhorio', -500, 'Renda/hipoteca'), mov('2026-11-02', 'Televisão', -300),
    ]), '2026-11-06')!
    expect(r.previsao).toBe(130000)
  })

  it('sem meses anteriores usa o ritmo, mas não adivinha nos primeiros dias', () => {
    expect(analisarGastos(estado([mov('2026-11-02', 'Loja', -10)]), '2026-11-03')!.previsao).toBeNull()
    expect(analisarGastos(estado([mov('2026-11-10', 'Loja', -100)]), '2026-11-11')!.previsao).toBe(30000)
  })

  it('um mês passado está completo, mesmo que o último movimento seja a meio', () => {
    const r = analisarGastos(estado([mov('2026-10-15', 'Loja', -100)]), '2026-11-06')!
    expect(r).toMatchObject({ completo: true, previsao: 10000, ateDia: 31 })
  })

  it('transferências internas e entradas não contam', () => {
    const r = analisarGastos(estado([mov('2026-10-15', 'Eu', -999, 'Transferência interna'), mov('2026-10-15', 'Patrão', 2000, 'Rendimento'), mov('2026-10-15', 'Loja', -10)]), '2026-11-06')!
    expect(r.gasto).toBe(1000)
  })
})

describe('alertas', () => {
  const base = [
    mov('2026-09-05', 'Bar', -50), mov('2026-09-25', 'Bar', -50),
    mov('2026-10-05', 'Bar', -50), mov('2026-10-25', 'Bar', -50),
  ]

  it('avisa quando a categoria passa do costume', () => {
    const r = analisarGastos(estado([...base, mov('2026-11-05', 'Bar', -120)]), '2026-11-06')!
    expect(r.alertas).toEqual([{ categoria: 'Lazer', gasto: 12000, media: 10000, tipo: 'acima' }])
  })

  it('avisa quando está perto do habitual a meio do mês', () => {
    const r = analisarGastos(estado([...base, mov('2026-11-05', 'Bar', -90)]), '2026-11-06')!
    expect(r.alertas[0].tipo).toBe('perto')
  })

  it('não avisa de uma despesa que é sempre paga no início do mês', () => {
    const r = analisarGastos(estado([
      mov('2026-09-01', 'Senhorio', -500, 'Renda/hipoteca'), mov('2026-10-01', 'Senhorio', -500, 'Renda/hipoteca'), mov('2026-11-01', 'Senhorio', -500, 'Renda/hipoteca'),
    ]), '2026-11-06')!
    expect(r.alertas).toEqual([])
  })

  it('não avisa de dinheiro investido nem com menos de dois meses de referência', () => {
    const r = analisarGastos(estado([
      mov('2026-09-05', 'Corretora', -100, 'Stocks'), mov('2026-10-05', 'Corretora', -100, 'Stocks'), mov('2026-11-05', 'Corretora', -900, 'Stocks'),
    ]), '2026-11-06')!
    expect(r.alertas).toEqual([])
    expect(analisarGastos(estado([mov('2026-10-05', 'Bar', -10), mov('2026-11-05', 'Bar', -900)]), '2026-11-06')!.alertas).toEqual([])
  })
})

describe('despesas recorrentes', () => {
  const netflix = (d: string, v: number) => mov(d, 'Netflix', v, 'Netflix+Amazon')

  it('deteta a subscrição e o aumento de preço', () => {
    const [r] = detetarRecorrentes(estado([netflix('2026-08-12', -10), netflix('2026-09-12', -10), netflix('2026-10-13', -13)]))
    expect(r).toMatchObject({ nome: 'Netflix', valor: 1300, anterior: 1000, subiu: true, dia: 12, proxima: '2026-11-12', meses: 3 })
  })

  it('o supermercado não é uma subscrição', () => {
    const compras = ['08', '09', '10'].flatMap((m) => [mov(`2026-${m}-03`, 'Continente', -40, 'Compras'), mov(`2026-${m}-17`, 'Continente', -60, 'Compras')])
    expect(detetarRecorrentes(estado(compras))).toEqual([])
  })

  it('valores muito diferentes não contam, nem o que deixou de aparecer', () => {
    expect(detetarRecorrentes(estado([netflix('2026-08-12', -10), netflix('2026-09-12', -90), netflix('2026-10-12', -10)]))).toEqual([])
    expect(detetarRecorrentes(estado([netflix('2026-01-12', -10), netflix('2026-02-12', -10), netflix('2026-03-12', -10), mov('2026-09-01', 'Loja', -5), mov('2026-10-01', 'Loja', -5)]))).toEqual([])
  })

  it('o dia 31 passa para o último dia do mês seguinte', () => {
    const [r] = detetarRecorrentes(estado([mov('2026-11-30', 'Ginásio', -30), mov('2026-12-31', 'Ginásio', -30), mov('2027-01-31', 'Ginásio', -30)]))
    expect(r.proxima).toBe('2027-02-28')
  })

  it('a próxima data nunca fica no passado, mesmo que o extrato ainda não tenha o pagamento deste mês', () => {
    const pagamentos = [netflix('2026-08-02', -10), netflix('2026-09-02', -10), netflix('2026-10-02', -10)]
    expect(detetarRecorrentes(estado(pagamentos), '2026-11-09')[0].proxima).toBe('2026-12-02')
    expect(detetarRecorrentes(estado(pagamentos), '2026-11-02')[0].proxima).toBe('2026-11-02')
    expect(detetarRecorrentes(estado(pagamentos), '2026-10-20')[0].proxima).toBe('2026-11-02')
  })
})
