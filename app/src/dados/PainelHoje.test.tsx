import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PainelHoje } from './PainelHoje'

afterEach(cleanup)

const evento = (data: string, titulo: string) => ({ tipo: 'pessoal' as const, data, inicio: '10:00', dataFim: data, fim: '11:00', titulo, detalhes: '' })

describe('painel de hoje', () => {
  it('mostra só os eventos de hoje e abre a secção', async () => {
    const onAbrir = vi.fn()
    const carregar = async () => ({ eventos: [evento('2026-11-06', 'Dentista'), evento('2026-11-07', 'Amanhã')], gastoMes: 12345, previsao: 20000, alertas: 1 })
    render(<PainelHoje hoje="2026-11-06" porComprar={3} carregar={carregar} onAbrir={onAbrir} />)
    expect(await screen.findByText('10:00 Dentista')).toBeInTheDocument()
    expect(screen.queryByText(/Amanhã/)).toBeNull()
    expect(screen.getByText('3 por comprar')).toBeInTheDocument()
    expect(screen.getByText(/1 aviso/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Casa/ }))
    expect(onAbrir).toHaveBeenCalledWith('compras')
  })

  it('se os dados falharem, continua a mostrar a casa e esconde as finanças', async () => {
    render(<PainelHoje hoje="2026-11-06" porComprar={0} carregar={() => Promise.reject(new Error('x'))} onAbrir={() => {}} />)
    expect(await screen.findByText('Sem eventos')).toBeInTheDocument()
    expect(screen.getByText('Nada por comprar')).toBeInTheDocument()
    expect(screen.queryByText('Finanças')).toBeNull()
  })
})
