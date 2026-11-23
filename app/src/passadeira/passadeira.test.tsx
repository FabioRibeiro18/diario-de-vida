import { montarPedidoTreinador } from './treinador'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createDayStore, type DayData, type RemoteDay } from '../dados/dayStore'
import { PassadeiraPage } from './PassadeiraPage'
import { guardarDiasPausa, lerDiasPausa, analisarHistorico, bateuRecorde, gerarPlano, calorias, concluirSessao, estadoDaSessao, estatisticas, lerPlano, ritmo, treinoParaPatch, ultimoPeso, validarTreino, velocidade } from './passadeira'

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
    render(<PassadeiraPage store={store} hoje={HOJE} carregarPlano={carregar} guardarPlano={vi.fn()} />)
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
    expect(await screen.findByText('Sem plano para estes dias.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Plano de hoje' })).toHaveTextContent('Sem plano para hoje')
  })
})

describe('plano a partir do histórico', () => {
  const dias = [dia('2026-10-01', '60', '6'), dia('2026-11-03', '40', '2'), dia('2026-11-04', '20', '1'), dia('2026-11-05', 'x', '1')]

  it('usa todas as sessões na média e só as completas', () => {
    const h = analisarHistorico(dias, '2026-11-06')
    expect(h).toMatchObject({ sessoes: 3, kmTotal: 9, minutosTotal: 120, velocidadeMedia: 4.5 })
    expect(analisarHistorico([dia('a', '', '1')], HOJE)).toBeNull()
  })

  it('só olha para as 8 sessões mais recentes na base do plano', () => {
    const muitas = Array.from({ length: 9 }, (_, i) => dia(`2026-10-${String(i + 10)}`, i === 0 ? '600' : '30', '2'))
    expect(analisarHistorico(muitas, HOJE)?.minutosRecentes).toBe(30)
  })

  it('gera 7 dias legíveis, com a velocidade real e progressão pequena', () => {
    const h = analisarHistorico(dias, '2026-11-06')
    if (!h) throw new Error('sem histórico')
    const lidas = lerPlano(gerarPlano(h, dias, '2026-11-06'), '2026-11-06')
    expect(lidas).toHaveLength(7)
    expect(lidas[0].data).toBe('2026-11-06')
    const treinos = lidas.filter((s) => !s.descanso)
    expect(treinos.length).toBeGreaterThanOrEqual(3)
    expect(treinos[1].minutos).toBe((treinos[0].minutos as number) + 1)
    for (const s of treinos) expect(velocidade(s.minutos as number, s.distancia as number)).toBeCloseTo(h.velocidadeRecente, 1)
  })

  it('respeita os dias de pausa escolhidos e treina nos outros', () => {
    const h = analisarHistorico(dias, '2026-11-06')
    if (!h) throw new Error('sem histórico')
    // 2026-11-06 é sexta; pausa à quarta (3) e ao domingo (0)
    const lidas = lerPlano(gerarPlano(h, dias, '2026-11-06', [3, 0]), '2026-11-06')
    expect(lidas.filter((s) => s.descanso).map((s) => s.data)).toEqual(['2026-11-08', '2026-11-11'])
    const treinos = lidas.filter((s) => !s.descanso)
    expect(treinos).toHaveLength(5)
    expect(treinos[4].minutos).toBe((treinos[0].minutos as number) + 4)
  })

  it('guarda os dias de pausa e recusa lixo', () => {
    const d = new Map<string, string>()
    const s = { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v) }
    expect(lerDiasPausa(s, 'u')).toEqual([])
    guardarDiasPausa(s, 'u', [3, 0])
    expect(lerDiasPausa(s, 'u')).toEqual([3, 0])
    d.set('dv2:u:dias-pausa', '[9,"x",2]')
    expect(lerDiasPausa(s, 'u')).toEqual([2])
    d.set('dv2:u:dias-pausa', 'lixo')
    expect(lerDiasPausa(s, 'u')).toEqual([])
  })

  it('começa amanhã se hoje já houve treino', () => {
    const h = analisarHistorico(dias, HOJE.replace('05', '04'))
    if (!h) throw new Error('sem histórico')
    expect(lerPlano(gerarPlano(h, dias, '2026-11-04'), '2026-11-04')[0].data).toBe('2026-11-05')
  })
})

describe('PassadeiraPage: rascunhos e plano', () => {
  function montar(dados: Record<string, DayData>, plano: string | null = null, guardar = vi.fn(async () => {})) {
    window.sessionStorage.clear()
    const remote = {
      fetchRange: vi.fn(async (): Promise<RemoteDay[]> => Object.entries(dados).map(([date, d]) => ({ date, dados: d, versao: 1 }))),
      // como o merge_dia: devolve o dia inteiro, já com o que chegou
      mergeDay: vi.fn(async (d: string, patch: DayData) => ({ versao: 2, dados: (dados[d] = { ...dados[d], ...patch }) })),
    }
    const m = new Map<string, string>()
    const store = createDayStore({ remote, storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }, uid: 'u' })
    render(<PassadeiraPage store={store} hoje={HOJE} carregarPlano={async () => plano} guardarPlano={guardar} />)
    return { store, guardar, user: userEvent.setup() }
  }

  it('não perde o que foi escrito ao mudar de dia sem guardar', async () => {
    const { store, user } = montar({})
    await user.click(screen.getByRole('button', { name: 'Ontem' }))
    await user.type(screen.getByLabelText('Tempo (min)'), '35')
    await user.click(screen.getByRole('button', { name: 'Hoje' }))
    expect(screen.getByLabelText('Tempo (min)')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Ontem' }))
    expect(screen.getByLabelText('Tempo (min)')).toHaveValue('35')
    expect(screen.getByText(/Por guardar/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar treino' }))
    expect(store.getDay('2026-11-04').treadmillTime).toBe('35')
    expect(screen.queryByText(/Por guardar/)).toBeNull()
  })

  it('move um treino para o dia anterior, sem pisar outro', async () => {
    const { store, user } = montar({ [HOJE]: { treadmillTime: '35', treadmillDistance: '2' } })
    await user.click(await screen.findByRole('button', { name: 'Mover para o dia anterior' }))
    expect(store.getDay('2026-11-04')).toMatchObject({ treadmillTime: '35', treadmillDistance: '2' })
    expect(store.getDay(HOJE).treadmillTime).toBe('')
    cleanup()
    const b = montar({ [HOJE]: { treadmillTime: '35' }, '2026-11-04': { treadmillTime: '20' } })
    await b.user.click(await screen.findByRole('button', { name: 'Mover para o dia anterior' }))
    expect(b.store.getDay('2026-11-04').treadmillTime).toBe('20')
    expect(b.store.getDay(HOJE).treadmillTime).toBe('35')
  })

  it('mostra só o plano de hoje em destaque', async () => {
    montar({}, `${HOJE}: 2 km, 30 min\n2026-11-06: 3 km, 40 min`)
    const destaque = screen.getByRole('region', { name: 'Plano de hoje' })
    await waitFor(() => expect(destaque).toHaveTextContent('2 km, 30 min'))
    expect(destaque).not.toHaveTextContent('3 km')
  })

  it('gera, mostra e só guarda depois de confirmar', async () => {
    const { guardar, user } = montar({ '2026-11-04': { treadmillTime: '40', treadmillDistance: '2' } })
    await user.click(await screen.findByRole('button', { name: 'Gerar plano com o histórico' }))
    expect(screen.getByText('Proposta para os próximos 7 dias')).toBeInTheDocument()
    expect(guardar).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Usar este plano' }))
    await waitFor(() => expect(guardar).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('Proposta para os próximos 7 dias')).toBeNull()
    expect(screen.getByRole('region', { name: 'Plano de hoje' })).toHaveTextContent('40 min')
  })
})

describe('Treinador', () => {
  const h = { sessoes: 3, kmTotal: 9, minutosTotal: 120, velocidadeMedia: 4.5, minutosRecentes: 40, kmRecentes: 3, velocidadeRecente: 4.5, porSemana: 3 }

  it('só envia números de treino', () => {
    const p = montarPedidoTreinador(h, { texto: '2026-11-05: 2 km, 30 min', data: HOJE, minutos: 30, velocidade: null, distancia: 2, descanso: false })
    expect(p).toContain('Sessões no total: 3')
    expect(p).toContain('Plano de hoje: 2 km, 30 min.')
    expect(montarPedidoTreinador(h, undefined)).not.toContain('Plano de hoje')
  })

  it('mostra o conselho e explica falhas, só com histórico', async () => {
    const remote = { fetchRange: async (): Promise<RemoteDay[]> => [{ date: '2026-11-04', dados: { treadmillTime: '40', treadmillDistance: '2' }, versao: 1 }], mergeDay: vi.fn() }
    const m = new Map<string, string>()
    const store = createDayStore({ remote, storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }, uid: 'u', setTimer: () => {} })
    const pedir = vi.fn().mockResolvedValueOnce('Mantém o ritmo.').mockRejectedValueOnce(new Error('Modelo desligado.'))
    render(<PassadeiraPage store={store} hoje={HOJE} carregarPlano={async () => null} guardarPlano={vi.fn()} pedir={pedir} />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Pedir conselho' }))
    expect(await screen.findByText('Mantém o ritmo.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pedir conselho' }))
    expect(await screen.findByText('Modelo desligado.')).toBeInTheDocument()
  })
})

describe('PassadeiraPage de um dia para o outro', () => {
  it('quem estava em hoje passa para o novo dia; quem escolheu outro dia fica lá', async () => {
    const m = new Map<string, string>()
    const store = createDayStore({ remote: { fetchRange: async () => [], mergeDay: vi.fn(async (_d: string, patch: DayData) => ({ versao: 1, dados: patch })) }, storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }, uid: 'u', setTimer: () => {} })
    const props = { store, carregarPlano: async () => null, guardarPlano: vi.fn() }
    const { rerender } = render(<PassadeiraPage {...props} hoje="2026-11-05" />)
    expect(screen.getByLabelText('Dia do treino')).toHaveValue('2026-11-05')
    rerender(<PassadeiraPage {...props} hoje="2026-11-06" />)
    expect(screen.getByLabelText('Dia do treino')).toHaveValue('2026-11-06')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ontem' }))
    rerender(<PassadeiraPage {...props} hoje="2026-11-07" />)
    expect(screen.getByLabelText('Dia do treino')).toHaveValue('2026-11-05')
  })
})
