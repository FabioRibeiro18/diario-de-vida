import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DiaDatado } from '../dados/pesoSono'
import { somarDias } from '../dados/resumoDia'
import { BalancoCard } from './BalancoCard'
import { balancoDaSemana, balancoDevido, contextoDaSemana } from './balanco'
import { relacoes } from './relacoes'

afterEach(cleanup)

const HOJE = '2026-11-08'
// dias: 0 é hoje, 1 é ontem…
const dia = (atras: number, dados: Record<string, unknown>): DiaDatado => ({ data: somarDias(HOJE, -atras), dados })
const sono = (h: number) => ({ bedtime: '23:00', waketime: `${String(h - 1).padStart(2, '0')}:00` })

describe('balanço', () => {
  const dias = [
    dia(0, { ...sono(8), weight: '80', treadmillTime: '30', treadmillDistance: '3', meals: { lunch: [{ name: 'x', cal: 2500 }] } }),
    dia(1, { ...sono(8), moodCheckin: { mood: 4 } }),
    dia(8, { ...sono(6), weight: '81' }),
    dia(9, { ...sono(6) }),
  ]

  it('compara com a semana anterior e tira conclusões', () => {
    const b = balancoDaSemana(dias, HOJE, 2000)
    expect(b).toMatchObject({ sono: 8, sonoAnterior: 6, peso: 80, pesoDiferenca: -1, sessoes: 1, sessoesAnterior: 0, km: 3, humor: 4 })
    expect(b.conclusoes[0]).toContain('Dormiste mais')
    expect(b.conclusoes[1]).toContain('desceu 1 kg')
    expect(b.conclusoes).toHaveLength(3)
  })

  it('sem dados não inventa nada', () => {
    const b = balancoDaSemana([], HOJE)
    expect(b).toMatchObject({ sono: null, peso: null, kcal: null, sessoes: 0, conclusoes: [] })
  })

  it('o aviso é só ao domingo depois das 18h e uma vez', () => {
    expect(balancoDevido(new Date(2026, 10, 8, 18, 0), null)).toBe(true)
    expect(balancoDevido(new Date(2026, 10, 8, 17, 59), null)).toBe(false)
    expect(balancoDevido(new Date(2026, 10, 7, 20, 0), null)).toBe(false)
    expect(balancoDevido(new Date(2026, 10, 8, 19, 0), '2026-11-08')).toBe(false)
    expect(balancoDevido(new Date(2026, 10, 8, 19, 0), '2026-11-01')).toBe(true)
  })

  it('o contexto do chat traz a semana e os objetivos, sem dinheiro', () => {
    const c = contextoDaSemana(dias, HOJE, dias[0].dados, { metaKcal: 2000, pesoObjetivo: 75, proximaSessao: '30 min' })
    expect(c).toContain('Últimos 7 dias: sono médio 8.0 h')
    expect(c).toContain('meta de 2000 kcal')
    expect(c).toContain('peso objetivo 75 kg')
    expect(c).toContain('próxima sessão de passadeira: 30 min')
    expect(c).not.toMatch(/gastos|euros/i)
  })

  it('o resumo escrito usa só o modelo local e recebe o total de gastos', async () => {
    const pedirLocal = vi.fn(async () => 'Boa semana.')
    render(<BalancoCard dias={dias} hoje={HOJE} pedirLocal={pedirLocal} gastosEntre={async () => 12345} />)
    await userEvent.click(screen.getByRole('button', { name: 'Pedir um resumo ao modelo local' }))
    expect(await screen.findByText('Boa semana.')).toBeInTheDocument()
    const pedido = (pedirLocal.mock.calls as unknown as [{ userPrompt: string }][])[0][0]
    expect(pedido.userPrompt).toContain('gastos da semana 123.45 euros')
  })

  it('se o modelo falhar, diz o que fazer e o balanço continua visível', async () => {
    render(<BalancoCard dias={dias} hoje={HOJE} pedirLocal={() => Promise.reject(new Error('x'))} />)
    await userEvent.click(screen.getByRole('button', { name: 'Pedir um resumo ao modelo local' }))
    expect(await screen.findByText(/Ollama/)).toBeInTheDocument()
    expect(screen.getByText('Dormiste mais', { exact: false })).toBeInTheDocument()
  })

  it('não deixa avançar para lá de hoje', () => {
    render(<BalancoCard dias={dias} hoje={HOJE} />)
    expect(screen.getByRole('button', { name: 'Semana seguinte' })).toBeDisabled()
  })
})

describe('relações', () => {
  const muitos = (n: number, inicio: number, dados: Record<string, unknown>) => Array.from({ length: n }, (_, i) => dia(inicio + i, dados))

  it('precisa de pelo menos 5 dias em cada grupo', () => {
    const d = [...muitos(4, 0, { ...sono(8), treadmillTime: '30' }), ...muitos(10, 10, sono(6))]
    expect(relacoes(d, HOJE)).toEqual([])
  })

  it('assinala diferenças e ignora as pequenas', () => {
    const d = [...muitos(5, 0, { ...sono(8), treadmillTime: '30' }), ...muitos(5, 10, sono(6))]
    const r = relacoes(d, HOJE)
    expect(r).toHaveLength(1)
    expect(r[0].texto).toContain('Nos dias com passadeira dormes 8h00; nos outros, 6h00')
    expect(r[0]).toMatchObject({ diasA: 5, diasB: 5 })
    const iguais = [...muitos(5, 0, { ...sono(7), treadmillTime: '30' }), ...muitos(5, 10, sono(7))]
    expect(relacoes(iguais, HOJE)).toEqual([])
  })

  it('não usa dias fora da janela', () => {
    const d = [...muitos(5, 200, { ...sono(8), treadmillTime: '30' }), ...muitos(5, 300, sono(6))]
    expect(relacoes(d, HOJE)).toEqual([])
  })
})
