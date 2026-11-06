import { ArranqueCard } from './ArranqueCard'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LoginForm } from '../auth/LoginForm'
import { createDayStore, type DayData, type RemoteDay } from '../dados/dayStore'
import { ContaPage, type ContaApi } from './ContaPage'
import { gerarExportacao, lerPerfil, patchDeHoje, pesoInicial, pesoMaisRecente, progresso, validarPalavraPasse, validarPerfil } from './conta'

const HOJE = '2026-11-05'

describe('regras', () => {
  it('lê o perfil e aguenta dados em falta', () => {
    expect(lerPerfil({ perfil: { altura: 175, pesoObjetivo: 75 } })).toEqual({ altura: 175, pesoObjetivo: 75, metaKcal: null })
    expect(lerPerfil(null)).toEqual({ altura: null, pesoObjetivo: null, metaKcal: null })
  })

  it('valida com os limites da app antiga', () => {
    expect(validarPerfil({ altura: '175', peso: '80,5', objetivo: '' })).toBeNull()
    expect(validarPerfil({ altura: '90', peso: '20', objetivo: '400' })).toBe('Verifica: altura (100 a 250 cm), peso atual (30 a 300 kg), peso objetivo (30 a 300 kg).')
    expect(validarPerfil({ altura: 'x', peso: '', objetivo: '' })).toContain('altura')
  })

  it('reflete no dia só o que mudou', () => {
    expect(patchDeHoje({ altura: '175', peso: '80', objetivo: '75' }, { height: '175', weightGoal: '75' }, '80', '08:00')).toEqual({})
    expect(patchDeHoje({ altura: '175', peso: '79,5', objetivo: '' }, { height: '175' }, '80', '08:00')).toEqual({ weight: '79.5', weightTime: '08:00' })
  })

  it('encontra o primeiro e o último peso', () => {
    const dias = [{ data: 'a', dados: {} }, { data: 'b', dados: { weight: '90' } }, { data: 'c', dados: { weight: '85' } }, { data: 'd', dados: {} }]
    expect(pesoInicial(dias)).toBe(90)
    expect(pesoMaisRecente(dias)).toEqual({ data: 'c', peso: 85 })
    expect(pesoMaisRecente([])).toBeNull()
  })

  it('limita o progresso entre 0 e 100%', () => {
    expect(progresso(90, 85, 80)).toBe(0.5)
    expect(progresso(90, 95, 80)).toBe(0)
    expect(progresso(90, 75, 80)).toBe(1)
    expect(progresso(80, 80, 80)).toBe(1)
  })

  it('valida a palavra-passe', () => {
    expect(validarPalavraPasse('123', '123')).toMatch(/6/)
    expect(validarPalavraPasse('123456', '654321')).toMatch(/coincidem/)
    expect(validarPalavraPasse('123456', '123456')).toBeNull()
  })

  it('exporta no formato da app antiga', () => {
    const j = JSON.parse(gerarExportacao([{ data: HOJE, dados: { weight: '80' } }], { perfil: {} }, new Date('2026-11-05T10:00:00Z')))
    expect(j).toEqual({ version: 2, exportedAt: '2026-11-05T10:00:00.000Z', days: { [HOJE]: { weight: '80' } }, config: { perfil: {} } })
  })
})

describe('LoginForm com conta nova', () => {
  it('cria conta depois de validar', async () => {
    const criar = vi.fn().mockResolvedValue(undefined)
    render(<LoginForm onEntrar={vi.fn()} onCriarConta={criar} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
    await user.type(screen.getByLabelText('Email'), 'a@b.pt')
    await user.type(screen.getByLabelText('Palavra-passe'), '123456')
    await user.type(screen.getByLabelText('Repetir palavra-passe'), '000000')
    const enviar = screen.getAllByRole('button', { name: 'Criar conta' })[1]
    await user.click(enviar)
    expect(screen.getByRole('alert')).toHaveTextContent('não coincidem')
    expect(criar).not.toHaveBeenCalled()
    await user.clear(screen.getByLabelText('Repetir palavra-passe'))
    await user.type(screen.getByLabelText('Repetir palavra-passe'), '123456')
    await user.click(enviar)
    expect(criar).toHaveBeenCalledWith('a@b.pt', '123456')
  })

  it('pede a recuperação e explica para onde vai o link', async () => {
    const recuperar = vi.fn().mockResolvedValue(undefined)
    render(<LoginForm onEntrar={vi.fn()} onRecuperar={recuperar} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Esqueci-me da palavra-passe' }))
    expect(screen.getByRole('alert')).toHaveTextContent('email')
    await user.type(screen.getByLabelText('Email'), 'a@b.pt')
    await user.click(screen.getByRole('button', { name: 'Esqueci-me da palavra-passe' }))
    expect(await screen.findByRole('status')).toHaveTextContent('abre no browser')
    expect(recuperar).toHaveBeenCalledWith('a@b.pt')
  })

  it('explica o limite de emails', async () => {
    render(<LoginForm onEntrar={vi.fn()} onRecuperar={vi.fn().mockRejectedValue(new Error('email rate limit exceeded'))} />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'a@b.pt')
    await user.click(screen.getByRole('button', { name: 'Esqueci-me da palavra-passe' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('uma hora')
  })
})

describe('ContaPage', () => {
  function montar(dias: RemoteDay[], config: unknown = { perfil: { altura: 175, pesoObjetivo: 80 } }) {
    const m = new Map<string, string>()
    const mergeDay = vi.fn(async (_d: string, patch: DayData) => ({ versao: 2, dados: patch }))
    const store = createDayStore({
      remote: { fetchRange: async () => dias, mergeDay },
      storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) },
      uid: 'u',
      setTimer: () => {},
    })
    const api = {
      lerConfig: vi.fn(async () => config),
      gravarPerfil: vi.fn(async () => {}),
      alterarPalavraPasse: vi.fn(async () => {}),
      guardarFicheiro: vi.fn(),
    } satisfies ContaApi
    render(<ContaPage store={store} hoje={HOJE} email="a@b.pt" horaAgora={() => '08:00'} api={api} />)
    return { api, mergeDay, user: userEvent.setup() }
  }

  const dias = [
    { date: '2026-10-01', versao: 1, dados: { weight: '90' } },
    { date: '2026-11-01', versao: 1, dados: { weight: '85' } },
  ]

  it('mostra o ponto de situação', async () => {
    montar(dias)
    expect(await screen.findByText('50%')).toBeInTheDocument()
    expect(screen.getByText('27,8')).toBeInTheDocument()
    expect(screen.getByText('Faltam 5 kg para o objetivo')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
  })

  it('guarda o perfil e reflete o peso no dia de hoje', async () => {
    const { api, mergeDay, user } = montar(dias)
    const peso = await screen.findByLabelText('Peso atual (kg)')
    await waitFor(() => expect(peso).toHaveValue('85'))
    await user.clear(peso)
    await user.type(peso, '84')
    await user.click(screen.getByRole('button', { name: 'Guardar perfil' }))
    await waitFor(() => expect(api.gravarPerfil).toHaveBeenCalledWith({ altura: 175, pesoObjetivo: 80, metaKcal: null }))
    await waitFor(() => expect(mergeDay.mock.calls[0][1]).toMatchObject({ weight: '84', weightTime: '08:00', height: '175', weightGoal: '80' }))
  })

  it('valida e não grava valores fora dos limites', async () => {
    const { api, user } = montar(dias)
    const altura = await screen.findByLabelText('Altura (cm)')
    await user.clear(altura)
    await user.type(altura, '50')
    await user.click(screen.getByRole('button', { name: 'Guardar perfil' }))
    expect(screen.getByRole('alert')).toHaveTextContent('altura')
    expect(api.gravarPerfil).not.toHaveBeenCalled()
  })

  it('altera a palavra-passe e limpa os campos', async () => {
    const { api, user } = montar(dias)
    const nova = screen.getByLabelText('Palavra-passe nova')
    await user.type(nova, '123456')
    await user.type(screen.getByLabelText('Repetir palavra-passe'), '123456')
    await user.click(screen.getByRole('button', { name: 'Alterar palavra-passe' }))
    expect(api.alterarPalavraPasse).toHaveBeenCalledWith('123456')
    expect(await screen.findByText('Palavra-passe alterada.')).toBeInTheDocument()
    expect(nova).toHaveValue('')
  })

  it('exporta os dados', async () => {
    const { api, user } = montar(dias)
    await screen.findByText('50%')
    await user.click(screen.getByRole('button', { name: /Exportar/ }))
    await waitFor(() => expect(api.guardarFicheiro).toHaveBeenCalled())
    const [nome, conteudo] = api.guardarFicheiro.mock.calls[0] as unknown as [string, string]
    expect(nome).toBe(`diario-de-vida-${HOJE}.json`)
    expect(JSON.parse(conteudo).days['2026-11-01'].weight).toBe('85')
  })

  it('explica uma falha ao carregar', async () => {
    const m = new Map<string, string>()
    const store = createDayStore({
      remote: { fetchRange: async () => [], mergeDay: async () => ({ versao: 1, dados: {} }) },
      storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) },
      uid: 'u',
      setTimer: () => {},
    })
    const api: ContaApi = { lerConfig: async () => { throw new Error('x') }, gravarPerfil: vi.fn(), alterarPalavraPasse: vi.fn(), guardarFicheiro: vi.fn() }
    render(<ContaPage store={store} hoje={HOJE} email="a@b.pt" horaAgora={() => '08:00'} api={api} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('internet')
  })
})

describe('ArranqueCard', () => {
  it('mostra o estado e altera-o', async () => {
    const definir = vi.fn(async () => {})
    render(<ArranqueCard ler={async () => false} definir={definir} />)
    const caixa = await screen.findByRole('checkbox', { name: /Abrir com o Windows/ })
    await waitFor(() => expect(caixa).toBeEnabled())
    await userEvent.setup().click(caixa)
    expect(definir).toHaveBeenCalledWith(true)
    await waitFor(() => expect(caixa).toBeChecked())
  })

  it('não muda se falhar', async () => {
    render(<ArranqueCard ler={async () => false} definir={vi.fn().mockRejectedValue(new Error('x'))} />)
    const caixa = await screen.findByRole('checkbox', { name: /Abrir com o Windows/ })
    await waitFor(() => expect(caixa).toBeEnabled())
    await userEvent.setup().click(caixa)
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada mudou')
    expect(caixa).not.toBeChecked()
  })
})
