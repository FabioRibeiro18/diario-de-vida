import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DiaPage } from './DiaPage'
import { createDayStore, type DayData, type RemoteDays } from './dayStore'
import { dataLocal } from './resumoDia'

function montar(dados: DayData, versao = 1) {
  const m = new Map<string, string>()
  const remote: RemoteDays = {
    fetchRange: vi.fn(async (_from: string, to: string) => [{ date: to, dados, versao }]),
    mergeDay: vi.fn(async (_d: string, patch: DayData) => ({ versao: versao + 1, dados: { ...dados, ...patch } })),
  }
  const store = createDayStore({
    remote,
    storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) },
    uid: 'u1',
    setTimer: () => {},
  })
  render(<DiaPage store={store} />)
  return { remote }
}

describe('DiaPage', () => {
  it('mostra os registos guardados', async () => {
    montar({ waterCount: 3, weight: '80', meals: { lunch: [{ name: 'Arroz', cal: 500 }] } })
    expect(await screen.findByText('Arroz', { selector: '.linha-titulo' })).toBeVisible()
    expect(screen.getByRole('region', { name: 'Resumo do dia' })).toHaveTextContent('80 kg')
    expect(screen.getByRole('region', { name: 'Resumo do dia' })).toHaveTextContent('500')
  })

  it('mostra nomes com HTML como texto', async () => {
    const nome = '<img src=x onerror="window.__xss=1">'
    montar({ meals: { lunch: [{ name: nome, cal: 1 }] } })
    expect(await screen.findByText(nome, { selector: '.linha-titulo' })).toBeVisible()
    expect(document.querySelector('.cartao img')).toBeNull()
  })

  it('o botão de água grava só esse campo', async () => {
    const { remote } = montar({ waterCount: 3, campoDaAppAntiga: 'manter' })
    const user = userEvent.setup()
    const copos = await screen.findByText(/de 10 copos/)
    await waitFor(() => expect(copos.parentElement).toHaveTextContent('3 de 10 copos'))
    await user.click(screen.getByRole('button', { name: 'Mais um copo' }))
    await waitFor(() => expect(remote.mergeDay).toHaveBeenCalled())
    const [data, patch] = vi.mocked(remote.mergeDay).mock.calls[0]
    expect(data).toBe(dataLocal(new Date()))
    expect(patch.waterCount).toBe(4)
    expect(patch).not.toHaveProperty('campoDaAppAntiga')
  })

  it('o botão do treino soma meio litro', async () => {
    const { remote } = montar({ waterCount: 3 })
    const user = userEvent.setup()
    await screen.findByText(/de 10 copos/)
    await user.click(screen.getByRole('button', { name: 'Água do treino, meio litro' }))
    await waitFor(() => expect(remote.mergeDay).toHaveBeenCalled())
    expect(vi.mocked(remote.mergeDay).mock.calls[0][1].waterCount).toBe(5.5)
    expect(screen.getByText(/de 10 copos/).parentElement).toHaveTextContent('5,5 de 10 copos · 1,1 de 2 L')
  })

  it('não deixa avançar para o futuro e permite voltar atrás', async () => {
    montar({})
    const user = userEvent.setup()
    expect(screen.getByRole('button', { name: 'Dia seguinte' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Dia anterior' }))
    expect(screen.getByRole('button', { name: 'Dia seguinte' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Hoje' })).toBeInTheDocument()
  })
})
