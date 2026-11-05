import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createDayStore, type DayData, type RemoteDay } from '../dados/dayStore'
import { PassadeiraPage } from './PassadeiraPage'
import { bateuRecorde, calorias, concluirSessao, estadoDaSessao, estatisticas, lerPlano, ritmo, treinoParaPatch, ultimoPeso, validarTreino, velocidade } from './passadeira'

const HOJE = '2026-11-05'
const dia = (data: string, treadmillTime: string, treadmillDistance: string) => ({ data, dados: { treadmillTime, treadmillDistance } })

describe('cálculos', () => {
  it('velocidade e ritmo', () => {
    expect(velocidade(30, 5)).toBe(10)
    expect(velocidade(0, 5)).toBe(0)
    expect(ritmo(10)).toBe('6:00')
    expect(ritmo(0)).toBeNull()
    expect(ritmo(60 / 5.9999)).toBe('6:00')
  })

  it('calorias com a fórmula da app antiga', () => {
    expect(calorias(30, 3, 0, 80)).toBeCloseTo(((0.1 * 100 * 80) / 1000) * 5 * 30, 5)
    expect(calorias(30, 5, 2, 80)).toBeCloseTo((((0.2 * (10000 / 60) + 0.9 * (10000 / 60) * 0.02) * 80) / 1000) * 5 * 30, 5)
    expect(calorias(30, 5, 0, 0)).toBe(0)
  })

  it('usa o peso mais recente', () => {
    expect(ultimoPeso([{ data: 'a', dados: { weight: '90' } }, { data: 'b', dados: { weight: '80' } }, { data: 'c', dados: {} }])).toBe(80)
  })

  it('estatísticas e sequência', () => {
    const s = estatisticas([dia('2026-11-01', '60', '5'), dia('2026-11-03', '30', '5'), dia('2026-11-04', '30', '2')], HOJE)
    expect(s).toMatchObject({ sessoes: 3, km: 12, minutos: 120, maiorDistancia: 5, maisLongo: 60, melhorVelocidade: 10, sequencia: 2 })
    expect(estatisticas([dia(HOJE, '30', '5'), dia('2026-11-04', '30', '5')], HOJE).sequencia).toBe(2)
    expect(estatisticas([dia('2026-11-03', '30', '5')], HOJE).sequencia).toBe(0)
  })

  it('valida e normaliza', () => {
    expect(validarTreino({ tempo: '', distancia: '', inclinacao: '' })).toMatch(/pelo menos/)
    expect(validarTreino({ tempo: '700', distancia: '', inclinacao: '' })).toMatch(/600/)
    expect(validarTreino({ tempo: '30', distancia: 'x', inclinacao: '' })).toMatch(/100/)
    expect(validarTreino({ tempo: '30', distancia: '5,5', inclinacao: '' })).toBeNull()
    expect(treinoParaPatch({ tempo: '30', distancia: '5,5', inclinacao: '' })).toEqual({ treadmillTime: '30', treadmillDistance: '5.5', treadmillIncline: '' })
  })

  it('só há recorde se já existir marca anterior', () => {
    expect(bateuRecorde([dia('a', '30', '5')], 'b', 6)).toBe(true)
    expect(bateuRecorde([dia('a', '30', '5')], 'b', 5)).toBe(false)
    expect(bateuRecorde([], 'b', 6)).toBe(false)
    expect(bateuRecorde([dia('b', '30', '5')], 'b', 6)).toBe(false)
  })
})

describe('lerPlano', () => {
  it('lê o formato ISO da app antiga', () => {
    const r = lerPlano('2026-11-05: 30 min a 6 km/h, 3 km\n2026-11-06: Descanso', HOJE)
    expect(r[0]).toMatchObject({ data: '2026-11-05', minutos: 30, velocidade: 6, distancia: 3, descanso: false })
    expect(r[1]).toMatchObject({ data: '2026-11-06', descanso: true })
  })

  it('não confunde km/h com distância', () => {
    expect(lerPlano('2026-11-05: 30 min a 6 km/h', HOJE)[0].distancia).toBeNull()
  })

  it('lê datas d/m e dias da semana, incluindo terça', () => {
    expect(lerPlano('- 06/11: 2 km', HOJE)[0].data).toBe('2026-11-06')
    expect(lerPlano('Terça: 2 km', HOJE)[0].data).toBe('2026-11-10')
    expect(lerPlano('sábado-feira 20 min', HOJE)[0].data).toBe('2026-11-07')
  })

  it('junta detalhes de linhas sem data à sessão anterior', () => {
    expect(lerPlano('2026-11-05: Corrida\n  5 km em 40 min', HOJE)[0]).toMatchObject({ distancia: 5, minutos: 40 })
  })

  it('ignora datas longe e mantém no máximo 7 sessões', () => {
    expect(lerPlano('2026-01-01: 2 km', HOJE)).toEqual([])
    const linhas = Array.from({ length: 12 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}: 2 km`).join('\n')
    const r = lerPlano(linhas, HOJE)
    expect(r).toHaveLength(7)
    expect(r[0].data).toBe(HOJE)
  })

  it('classifica o estado e cria o registo', () => {
    const s = lerPlano('2026-11-04: 30 min, 3 km', HOJE)[0]
    expect(estadoDaSessao(s, {}, HOJE)).toBe('falhado')
    expect(estadoDaSessao(s, { treadmillTime: '10' }, HOJE)).toBe('feito')
    expect(concluirSessao(s)).toEqual({ treadmillTime: '30', treadmillDistance: '3' })
    expect(concluirSessao({ ...s, minutos: null, distancia: null })).toBeNull()
  })
})

describe('PassadeiraPage', () => {
  function montar(dias: RemoteDay[], plano: string | null = null) {
    const m = new Map<string, string>()
    const mergeDay = vi.fn(async (_d: string, patch: DayData) => ({ versao: 2, dados: patch }))
    const store = createDayStore({
      remote: { fetchRange: async () => dias, mergeDay },
      storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) },
      uid: 'u',
      setTimer: () => {},
    })
    const carregar = vi.fn(async () => plano)
    render(<PassadeiraPage store={store} hoje={HOJE} carregarPlano={carregar} />)
    return { mergeDay, user: userEvent.setup() }
  }

  it('grava o treino, mostra as métricas e celebra o recorde', async () => {
    const { mergeDay, user } = montar([{ date: '2026-11-01', versao: 1, dados: { treadmillTime: '30', treadmillDistance: '3', weight: '80' } }])
    await screen.findByText('30 min · 3 km')
    await user.type(screen.getByLabelText('Tempo (min)'), '30')
    await user.type(screen.getByLabelText('Distância (km)'), '5')
    expect(screen.getByText('10 km/h')).toBeInTheDocument()
    expect(screen.getByText('6:00', { exact: false })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar treino' }))
    expect(mergeDay.mock.calls[0][1]).toMatchObject({ treadmillTime: '30', treadmillDistance: '5', treadmillIncline: '' })
    expect(await screen.findByText(/Novo recorde/)).toBeInTheDocument()
  })

  it('apagar pede confirmação', async () => {
    const { mergeDay, user } = montar([{ date: HOJE, versao: 1, dados: { treadmillTime: '30' } }])
    await user.click(await screen.findByRole('button', { name: 'Apagar treino' }))
    expect(mergeDay).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Confirmar/ }))
    await waitFor(() => expect(mergeDay.mock.calls[0][1]).toMatchObject({ treadmillTime: '' }))
  })

  it('regista uma sessão do plano', async () => {
    const { mergeDay, user } = montar([], '2026-11-05: 30 min, 3 km\n2026-11-06: 2 km')
    const botao = await screen.findByRole('button', { name: /Registar sessão/ })
    expect(screen.getAllByRole('button', { name: /Registar sessão/ })).toHaveLength(1)
    await user.click(botao)
    expect(mergeDay.mock.calls[0][0]).toBe(HOJE)
    expect(mergeDay.mock.calls[0][1]).toMatchObject({ treadmillTime: '30', treadmillDistance: '3' })
  })

  it('explica quando não há plano', async () => {
    montar([])
    expect(await screen.findByText(/Sem plano/)).toBeInTheDocument()
  })
})
