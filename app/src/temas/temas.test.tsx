import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TemasPage } from './TemasPage'
import { ordenarTemas, prazoDe, proximaDepoisDe, temasDevidos, type NotaTema, type Tema, type TemasApi } from './temas'

const tema = (p: Partial<Tema> = {}): Tema => ({
  id: 't1', user_id: 'eu', partilhado: true, titulo: 'Fertilidade', descricao: '', contacto: '', estado: 'ativo',
  frequencia_dias: 30, proxima_verificacao: '2026-11-07', aviso_email: false, criado_em: '', atualizado_em: '', ...p,
})

function apiFalsa(temas: Tema[] = [], notas: NotaTema[] = []): TemasApi {
  return {
    listar: vi.fn(async () => ({ temas, notas })),
    criar: vi.fn(async (t) => tema({ ...t, id: 'novo' })),
    alterar: vi.fn(async (id, patch) => ({ ...(temas.find((t) => t.id === id) ?? tema({ id })), ...patch })),
    apagar: vi.fn(async () => {}),
    registarNota: vi.fn(async (tema_id, data, texto) => ({ id: 'n', tema_id, user_id: 'eu', data, texto, origem: 'app' as const, criado_em: 'x' })),
  }
}

describe('regras dos temas', () => {
  it('calcula o prazo só para temas ativos', () => {
    expect(prazoDe(tema({ proxima_verificacao: '2026-11-05' }), '2026-11-07')).toEqual({ tipo: 'atrasado', dias: -2 })
    expect(prazoDe(tema(), '2026-11-07')).toEqual({ tipo: 'hoje', dias: 0 })
    expect(prazoDe(tema({ proxima_verificacao: '2026-11-10' }), '2026-11-07')).toEqual({ tipo: 'breve', dias: 3 })
    expect(prazoDe(tema({ estado: 'pausado' }), '2026-11-07')).toBeNull()
  })

  it('passa a próxima verificação para um mês depois e ordena por urgência', () => {
    expect(proximaDepoisDe('2026-11-07', 30)).toBe('2026-12-07')
    const a = tema({ id: 'a', proxima_verificacao: '2026-12-01' })
    const b = tema({ id: 'b', proxima_verificacao: '2026-11-01' })
    const c = tema({ id: 'c', estado: 'resolvido', proxima_verificacao: '2026-01-01' })
    expect(ordenarTemas([c, a, b]).map((t) => t.id)).toEqual(['b', 'a', 'c'])
    expect(temasDevidos([a, b, c], '2026-11-07').map((t) => t.id)).toEqual(['b'])
  })
})

describe('página Temas', () => {
  it('cria um tema partilhado por omissão', async () => {
    const api = apiFalsa()
    const user = userEvent.setup()
    render(<TemasPage api={api} hoje="2026-11-07" uid="eu" />)
    await user.click(await screen.findByRole('button', { name: 'Novo tema' }))
    await user.type(screen.getByLabelText('Tema'), 'Consulta de fertilidade')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(api.criar).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Consulta de fertilidade', partilhado: true, frequencia_dias: 30, proxima_verificacao: '2026-11-07' }))
    expect(await screen.findByRole('region', { name: 'Consulta de fertilidade' })).toBeInTheDocument()
  })

  it('regista o ponto de situação e marca a próxima verificação', async () => {
    const api = apiFalsa([tema()])
    const user = userEvent.setup()
    render(<TemasPage api={api} hoje="2026-11-07" uid="eu" />)
    const cartao = await screen.findByRole('region', { name: 'Fertilidade' })
    expect(within(cartao).getByText('Verificar hoje')).toBeInTheDocument()
    await user.click(within(cartao).getByRole('button', { name: 'Registar ponto de situação' }))
    await user.type(within(cartao).getByLabelText('O que soubeste'), 'Ainda em lista de espera')
    await user.click(within(cartao).getByRole('button', { name: 'Guardar registo' }))
    expect(api.registarNota).toHaveBeenCalledWith('t1', '2026-11-07', 'Ainda em lista de espera')
    expect(api.alterar).toHaveBeenCalledWith('t1', { proxima_verificacao: '2026-12-07' })
    expect(await within(cartao).findByText('Ainda em lista de espera')).toBeInTheDocument()
    expect(within(cartao).getByText('Verificar daqui a 30 dias')).toBeInTheDocument()
  })

  it('mostra quem registou e esconde apagar a temas da casa', async () => {
    const notas: NotaTema[] = [{ id: 'n1', tema_id: 't1', user_id: 'ela', data: '2026-10-07', texto: 'Liguei eu', origem: 'app', criado_em: 'a' }]
    render(<TemasPage api={apiFalsa([tema({ user_id: 'ela' })], notas)} hoje="2026-11-07" uid="eu" />)
    const cartao = await screen.findByRole('region', { name: 'Fertilidade' })
    expect(within(cartao).getByText('Registado pela casa')).toBeInTheDocument()
    expect(within(cartao).queryByRole('button', { name: 'Apagar' })).toBeNull()
  })

  it('avisa quando não carrega', async () => {
    const api = apiFalsa()
    api.listar = vi.fn().mockRejectedValue(new Error('x'))
    render(<TemasPage api={api} hoje="2026-11-07" uid="eu" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('internet')
  })
})
