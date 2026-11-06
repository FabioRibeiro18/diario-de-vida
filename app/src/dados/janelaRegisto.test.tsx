import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { JanelaRegisto, type Canal } from './JanelaRegisto'
import { prepararRegisto } from './registoTexto'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function criarCanal() {
  let ouvinte: ((r: { ok: boolean; mensagem: string }) => void) | null = null
  const canal: Canal = {
    enviar: vi.fn(),
    anular: vi.fn(),
    fechar: vi.fn(),
    aoResultado: (f) => {
      ouvinte = f
      return () => { ouvinte = null }
    },
  }
  return { canal, responder: (r: { ok: boolean; mensagem: string }) => act(() => ouvinte?.(r)) }
}

describe('preparar um registo', () => {
  it('devolve o que gravar e o que repor', () => {
    const r = prepararRegisto({ weight: '81' }, '80,5 kg', '08:00')
    expect(r).toMatchObject({ descricao: 'Peso: 80,5 kg', patch: { weight: '80.5', weightTime: '08:00' }, antes: { weight: '81', weightTime: '' } })
  })

  it('não grava o que não percebe', () => {
    expect(prepararRegisto({}, 'olá')).toBeNull()
  })
})

describe('janela do atalho', () => {
  it('envia o texto, mostra a resposta e permite anular', async () => {
    const { canal, responder } = criarCanal()
    render(<JanelaRegisto canal={canal} />)
    await userEvent.keyboard('2 copos{Enter}')
    expect(canal.enviar).toHaveBeenCalledWith('2 copos')
    responder({ ok: true, mensagem: 'Registado: Água.' })
    expect(screen.getByText(/Registado: Água/)).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Anular' }))
    expect(canal.anular).toHaveBeenCalled()
  })

  it('com um erro, mantém o texto para corrigir', async () => {
    const { canal, responder } = criarCanal()
    render(<JanelaRegisto canal={canal} />)
    await userEvent.keyboard('xpto{Enter}')
    responder({ ok: false, mensagem: 'Não percebi.' })
    expect(screen.getByText('Não percebi.')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveValue('xpto')
    expect(canal.fechar).not.toHaveBeenCalled()
  })

  it('Esc fecha e texto vazio não envia', async () => {
    const { canal } = criarCanal()
    render(<JanelaRegisto canal={canal} />)
    await userEvent.keyboard('{Enter}')
    expect(canal.enviar).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(canal.fechar).toHaveBeenCalled()
  })

  it('avisa se a janela principal não responder', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { canal } = criarCanal()
    render(<JanelaRegisto canal={canal} />)
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).keyboard('2 copos{Enter}')
    act(() => { vi.advanceTimersByTime(3100) })
    expect(screen.getByText(/não respondeu/)).toBeInTheDocument()
  })
})
