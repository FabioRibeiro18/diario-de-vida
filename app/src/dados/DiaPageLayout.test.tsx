import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DiaPage } from './DiaPage'
import { createDayStore, type DayData } from './dayStore'
import { dataLocal } from './resumoDia'

function montar(dados: DayData, plano: string | null = null) {
  const m = new Map<string, string>()
  const mergeDay = vi.fn(async (_d: string, patch: DayData) => ({ versao: 2, dados: { ...dados, ...patch } }))
  const store = createDayStore({
    remote: { fetchRange: async (_f: string, to: string) => [{ date: to, dados, versao: 1 }], mergeDay },
    storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) },
    uid: 'u',
    setTimer: () => {},
  })
  render(<DiaPage store={store} carregarPlano={async () => plano} />)
  return { mergeDay, user: userEvent.setup() }
}

describe('DiaPage: nova organização', () => {
  it('mostra o resumo no topo e o dia por ordem', async () => {
    montar({ weight: '80', waketime: '07:00', meals: { lunch: [{ name: 'Arroz', cal: 500, hora: '12:30' }] } })
    const faixa = await screen.findByRole('region', { name: 'Resumo do dia' })
    await within(faixa).findByText('500')
    expect(faixa).toHaveTextContent('80 kg')
    const tempos = [...document.querySelectorAll('.linha-tempo time')].map((t) => t.textContent)
    expect(tempos).toEqual(['07:00', '12:30', '—'])
  })

  it('mostra uma secção de cada vez, a começar em O teu dia', async () => {
    const { user } = montar({})
    expect(screen.getByRole('heading', { name: 'O teu dia' })).toBeVisible()
    expect(screen.getByLabelText('Peso (kg)')).not.toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Peso' }))
    expect(screen.getByLabelText('Peso (kg)')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'O teu dia', hidden: true })).not.toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Sono' }))
    expect(screen.getByLabelText('Peso (kg)')).not.toBeVisible()
    expect(screen.getByLabelText('Deitar')).toBeVisible()
  })

  it('não perde o que estava a ser escrito ao mudar de secção', async () => {
    const { user } = montar({})
    await user.click(screen.getByRole('button', { name: 'Peso' }))
    await user.type(screen.getByLabelText('Peso (kg)'), '80')
    await user.click(screen.getByRole('button', { name: 'Sono' }))
    await user.click(screen.getByRole('button', { name: 'Peso' }))
    expect(screen.getByLabelText('Peso (kg)')).toHaveValue('80')
  })

  it('guarda a hora nas refeições de hoje', async () => {
    const { mergeDay, user } = montar({})
    await user.click(screen.getByRole('button', { name: 'Refeição' }))
    await user.type(screen.getByRole('textbox', { name: 'Alimento em Almoço' }), 'Arroz{Enter}')
    const meals = (mergeDay.mock.calls[0][1] as { meals: { lunch: { hora?: string }[] } }).meals
    expect(meals.lunch[0].hora).toMatch(/^\d{2}:\d{2}$/)
  })

  it('não inventa a hora nas refeições de dias anteriores', async () => {
    const { mergeDay, user } = montar({})
    await user.click(screen.getByRole('button', { name: 'Dia anterior' }))
    await user.click(screen.getByRole('button', { name: 'Refeição' }))
    await user.type(screen.getByRole('textbox', { name: 'Alimento em Almoço' }), 'Arroz{Enter}')
    const meals = (mergeDay.mock.calls[0][1] as { meals: { lunch: { hora?: string }[] } }).meals
    expect(meals.lunch[0]).not.toHaveProperty('hora')
  })

  it('mostra a sessão de hoje como próximo passo e regista-a', async () => {
    const { mergeDay, user } = montar({}, `${dataLocal(new Date())}: 30 min, 3 km`)
    await screen.findByText('A seguir: passadeira')
    expect(screen.getByText('30 min, 3 km')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Registar sessão' }))
    expect(mergeDay.mock.calls[0][1]).toMatchObject({ treadmillTime: '30', treadmillDistance: '3' })
  })

  it('não mostra o próximo passo se o treino já foi feito', async () => {
    montar({ treadmillTime: '30' }, `${dataLocal(new Date())}: 30 min, 3 km`)
    await screen.findByText('Passadeira')
    expect(screen.queryByText('A seguir: passadeira')).toBeNull()
  })

  it('a faixa do resumo abre o separador certo', async () => {
    const { user } = montar({ weight: '80' })
    const faixa = await screen.findByRole('region', { name: 'Resumo do dia' })
    await user.click(within(faixa).getByRole('button', { name: /^Peso/ }))
    expect(screen.getByLabelText('Peso (kg)')).toBeVisible()
    await user.click(within(faixa).getByRole('button', { name: /^Sono/ }))
    expect(screen.getByLabelText('Deitar')).toBeVisible()
    expect(screen.getByText('Sono, 30 dias')).toBeVisible()
  })

  it('Alt+setas mudam de dia sem passar de hoje', async () => {
    const { user } = montar({})
    const titulo = () => screen.getByRole('heading', { level: 2 }).textContent
    expect(titulo()).toMatch(/^Hoje/)
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}')
    expect(titulo()).toMatch(/^Hoje/)
    await user.keyboard('{Alt>}{ArrowLeft}{/Alt}')
    expect(titulo()).not.toMatch(/^Hoje/)
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}')
    expect(titulo()).toMatch(/^Hoje/)
  })
})
