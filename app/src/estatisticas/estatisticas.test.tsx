import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createDayStore, type DayData, type RemoteDay } from '../dados/dayStore'
import { EstatisticasPage } from './EstatisticasPage'
import { Grafico } from './Grafico'
import { METRICAS, formatarHorasMin, limiteArredondado, relatorioDoMes, resumoSerie, serie } from './estatisticas'

const HOJE = '2026-11-05'

describe('séries', () => {
  it('cria um ponto por dia, com null nos dias sem registo', () => {
    const s = serie([{ data: '2026-11-04', dados: { weight: '80' } }], HOJE, 3, METRICAS.peso)
    expect(s).toEqual([
      { data: '2026-11-03', valor: null },
      { data: '2026-11-04', valor: 80 },
      { data: HOJE, valor: null },
    ])
  })

  it('não conta zeros nem valores inválidos como registos', () => {
    expect(METRICAS.agua({ waterCount: 0 })).toBeNull()
    expect(METRICAS.agua({ waterCount: 'x' })).toBeNull()
    expect(METRICAS.kcal({ meals: { lunch: [{ name: 'A', cal: 'x' }] } })).toBeNull()
    expect(METRICAS.trabalho({ workStart: '18:00', workEnd: '09:00' })).toBeNull()
  })

  it('calcula as métricas com as regras das outras secções', () => {
    expect(METRICAS.kcal({ meals: { lunch: [{ name: 'A', cal: '300' }], dinner: [{ name: 'B', cal: 200 }] } })).toBe(500)
    expect(METRICAS.sono({ bedtime: '23:30', waketime: '07:00' })).toBe(7.5)
    expect(METRICAS.trabalho({ workStart: '09:00', workEnd: '18:00' })).toBe(8)
  })

  it('resume sem contar dias vazios na média', () => {
    expect(resumoSerie([{ data: 'a', valor: 2 }, { data: 'b', valor: null }, { data: 'c', valor: 4 }])).toEqual({ dias: 2, media: 3, total: 6, primeiro: 2, ultimo: 4 })
    expect(resumoSerie([{ data: 'a', valor: null }]).media).toBeNull()
  })

  it('arredonda o limite do eixo', () => {
    expect(limiteArredondado(7)).toBe(10)
    expect(limiteArredondado(1500)).toBe(2000)
    expect(limiteArredondado(0)).toBe(1)
  })
})

describe('relatorioDoMes', () => {
  const dias: { data: string; dados: DayData }[] = [
    { data: '2026-10-31', dados: { weight: '100' } },
    { data: '2026-11-02', dados: { weight: '81', waterCount: 5, bedtime: '23:00', waketime: '07:00' } },
    { data: '2026-11-01', dados: { weight: '82', meals: { lunch: [{ name: 'Arroz', cal: 500 }] } } },
    { data: '2026-11-03', dados: { treadmillTime: '30', treadmillDistance: '3', moodCheckin: { mood: 3 } } },
    { data: '2026-11-04', dados: { hobbies: [] } },
  ]

  it('conta só o mês pedido, por ordem de data', () => {
    const r = relatorioDoMes(dias, 2026, 10)
    expect(r).toMatchObject({ diasNoMes: 30, registos: 3, diasRefeicoes: 1, nRefeicoes: 1, diasAgua: 1, diasTreino: 1, diasHumor: 1, treinoKm: 3, treinoMin: 30 })
    expect(r.pesos).toEqual([82, 81])
    expect(r.sono).toEqual([8])
  })

  it('aguenta um mês vazio', () => {
    expect(relatorioDoMes(dias, 2020, 0).registos).toBe(0)
  })

  it('formata horas', () => {
    expect(formatarHorasMin(7.5)).toBe('7h30')
    expect(formatarHorasMin(8)).toBe('8h00')
  })
})

describe('Grafico', () => {
  const pontos = [{ data: '2026-11-03', valor: 80 }, { data: '2026-11-04', valor: null }, { data: HOJE, valor: 81.5 }]

  it('explica quando não há dados', () => {
    render(<Grafico titulo="Peso" unidade="kg" tipo="linha" pontos={[{ data: HOJE, valor: null }]} />)
    expect(screen.getByText('Sem registos neste período.')).toBeInTheDocument()
    expect(document.querySelector('svg')).toBeNull()
  })

  it('mostra uma barra por dia com valor e nunca NaN', () => {
    const { container } = render(<Grafico titulo="Água" unidade="copos" tipo="barras" pontos={pontos} />)
    expect(container.querySelectorAll('.grafico-marca')).toHaveLength(2)
    expect(container.innerHTML).not.toContain('NaN')
  })

  it('funciona com todos os valores iguais', () => {
    const { container } = render(<Grafico titulo="Peso" unidade="kg" tipo="linha" pontos={[{ data: HOJE, valor: 80 }]} />)
    expect(container.innerHTML).not.toContain('NaN')
    expect(container.querySelectorAll('.grafico-ponto')).toHaveLength(1)
  })

  it('mostra o valor ao passar o rato, e o dia sem registo', () => {
    render(<Grafico titulo="Peso" unidade="kg" tipo="linha" pontos={pontos} />)
    fireEvent.mouseEnter(screen.getByTestId(`alvo-${HOJE}`))
    expect(screen.getByText('81,5 kg')).toBeInTheDocument()
    fireEvent.mouseEnter(screen.getByTestId('alvo-2026-11-04'))
    expect(screen.getByText('Sem registo')).toBeInTheDocument()
  })

  it('tem uma tabela com os mesmos dados', () => {
    render(<Grafico titulo="Peso" unidade="kg" tipo="linha" pontos={pontos} />)
    const tabela = screen.getByRole('table', { hidden: true })
    expect(within(tabela).getByText('81,5')).toBeInTheDocument()
    expect(within(tabela).getAllByRole('row', { hidden: true })).toHaveLength(3)
  })
})

describe('EstatisticasPage', () => {
  function montar(dias: RemoteDay[]) {
    const m = new Map<string, string>()
    const store = createDayStore({
      remote: { fetchRange: async () => dias, mergeDay: async () => ({ versao: 1, dados: {} }) },
      storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) },
      uid: 'u',
      setTimer: () => {},
    })
    render(<EstatisticasPage store={store} hoje={HOJE} />)
    return userEvent.setup()
  }

  it('mostra os dados e muda de período e de mês', async () => {
    const user = montar([
      { date: '2026-11-04', versao: 1, dados: { weight: '80' } },
      { date: HOJE, versao: 1, dados: { weight: '79' } },
      { date: '2026-09-01', versao: 1, dados: { waterCount: 4 } },
    ])
    expect(await screen.findByText('-1 kg no período')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '30 dias' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: '3 meses' }))
    expect(screen.getByText('Média 4 copos')).toBeInTheDocument()
    expect(screen.getByText('2 de 30 dias')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mês seguinte' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(screen.getByText('Não há registos neste mês.')).toBeInTheDocument()
  })
})
