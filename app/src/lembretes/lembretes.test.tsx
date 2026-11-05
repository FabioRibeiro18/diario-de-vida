import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RankingPage } from '../ranking/RankingPage'
import { LembretesCard } from './LembretesCard'
import { PREFS_PADRAO, guardarEnviados, lembretesDevidos, lerEnviados, lerPrefs, type Prefs } from './lembretes'

const HOJE = '2026-11-08' // domingo
const as = (h: number, m: number) => new Date(2026, 10, 8, h, m)
const ligado: Prefs = { ...PREFS_PADRAO, enabled: true, manha: '08:00' }
const ids = (r: { id: string }[]) => r.map((x) => x.id)

function memoria() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('lerPrefs', () => {
  it('usa os valores da app antiga e aguenta dados inválidos', () => {
    expect(lerPrefs(null)).toEqual(PREFS_PADRAO)
    expect(lerPrefs({ reminders: { enabled: true, manha: '08:00', pesoSemana: { enabled: false, dia: 3, hora: '07:00' } } })).toMatchObject({
      enabled: true, manha: '08:00', pesoSemana: { enabled: false, dia: 3, hora: '07:00' }, treino: { enabled: true, hora: '18:00' },
    })
    expect(lerPrefs({ reminders: { manha: 'lixo', pesoSemana: { dia: 9 } } })).toMatchObject({ enabled: false, manha: '', pesoSemana: { dia: 0 } })
  })
})

describe('lembretesDevidos', () => {
  it('não envia nada se estiverem desligados', () => {
    expect(lembretesDevidos({ ...ligado, enabled: false }, as(8, 0), HOJE, {}, null, [])).toEqual([])
  })

  it('envia dentro da janela de 6 minutos e não fora dela', () => {
    expect(ids(lembretesDevidos(ligado, as(7, 59), HOJE, {}, null, []))).toEqual([])
    expect(ids(lembretesDevidos(ligado, as(8, 0), HOJE, {}, null, []))).toEqual(['manha'])
    expect(ids(lembretesDevidos(ligado, as(8, 5), HOJE, {}, null, []))).toEqual(['manha'])
    expect(ids(lembretesDevidos(ligado, as(8, 6), HOJE, {}, null, []))).toEqual([])
  })

  it('não repete o que já foi enviado', () => {
    expect(lembretesDevidos(ligado, as(8, 1), HOJE, {}, null, ['manha'])).toEqual([])
  })

  it('a pesagem só aparece no dia certo', () => {
    expect(ids(lembretesDevidos(ligado, as(9, 0), HOJE, {}, null, []))).toEqual(['peso'])
    const segunda = new Date(2026, 10, 9, 9, 0)
    expect(lembretesDevidos(ligado, segunda, '2026-11-09', {}, null, [])).toEqual([])
  })

  it('o treino só aparece com sessão no plano e ainda por fazer', () => {
    const plano = '2026-11-08: 30 min, 3 km'
    expect(ids(lembretesDevidos(ligado, as(18, 0), HOJE, {}, plano, []))).toEqual(['treino'])
    expect(lembretesDevidos(ligado, as(18, 0), HOJE, {}, null, [])).toEqual([])
    expect(lembretesDevidos(ligado, as(18, 0), HOJE, { treadmillTime: '20' }, plano, [])).toEqual([])
    expect(lembretesDevidos(ligado, as(18, 0), HOJE, {}, '2026-11-08: Descanso', [])).toEqual([])
  })
})

describe('registo de enviados', () => {
  it('reinicia a cada dia e separa contas', () => {
    const s = memoria()
    guardarEnviados(s, 'u', HOJE, ['manha'])
    expect(lerEnviados(s, 'u', HOJE)).toEqual(['manha'])
    expect(lerEnviados(s, 'u', '2026-11-09')).toEqual([])
    expect(lerEnviados(s, 'x', HOJE)).toEqual([])
  })
})

describe('LembretesCard', () => {
  it('pede permissão ao ligar e não grava se for recusada', async () => {
    const guardar = vi.fn(async () => {})
    const permissao = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
    render(<LembretesCard inicial={PREFS_PADRAO} onGuardar={guardar} pedirPermissao={permissao} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('checkbox', { name: /Ligar lembretes/ }))
    await user.click(screen.getByRole('button', { name: 'Guardar lembretes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('permissão')
    expect(guardar).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Guardar lembretes' }))
    expect(await screen.findByText(/só aparecem com a app aberta/i)).toBeInTheDocument()
    expect(guardar).toHaveBeenCalledWith(expect.objectContaining({ enabled: true }))
  })

  it('desligar não pede permissão', async () => {
    const permissao = vi.fn()
    render(<LembretesCard inicial={PREFS_PADRAO} onGuardar={vi.fn(async () => {})} pedirPermissao={permissao} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Guardar lembretes' }))
    expect(await screen.findByText('Lembretes desligados.')).toBeInTheDocument()
    expect(permissao).not.toHaveBeenCalled()
  })
})

describe('RankingPage', () => {
  it('mostra posições, assinala o próprio e não interpreta HTML', async () => {
    const pedir = vi.fn(async () => [
      { pos: 1, nome: '<b>Ana</b>', valor: 12.5, eu: false },
      { pos: 2, nome: 'Eu', valor: 3, eu: true },
    ])
    render(<RankingPage pedir={pedir} />)
    expect(await screen.findByText('<b>Ana</b>')).toBeInTheDocument()
    expect(screen.getByText('12,5 km')).toBeInTheDocument()
    expect(screen.getByText('Eu (tu)')).toBeInTheDocument()
    expect(pedir).toHaveBeenCalledWith('km', 'mes')
  })

  it('volta a pedir ao mudar a métrica', async () => {
    const pedir = vi.fn(async () => [{ pos: 1, nome: 'A', valor: 5, eu: false }])
    render(<RankingPage pedir={pedir} />)
    await screen.findByText('5 km')
    await userEvent.setup().selectOptions(screen.getByLabelText('Métrica'), 'dias')
    expect(await screen.findByText('5 dias')).toBeInTheDocument()
    expect(pedir).toHaveBeenLastCalledWith('dias', 'mes')
  })

  it('explica erros e ranking vazio', async () => {
    const { unmount } = render(<RankingPage pedir={vi.fn().mockRejectedValue(new Error('x'))} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('internet')
    unmount()
    render(<RankingPage pedir={vi.fn(async () => [])} />)
    expect(await screen.findByText('Ainda não há participantes.')).toBeInTheDocument()
  })
})
