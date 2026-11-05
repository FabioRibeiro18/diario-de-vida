import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { IaCard } from './IaCard'
import type { PedidoIa } from './ia'
import { criarIaLocal, criarPedirIa, escolherModelo, guardarModelo, guardarModo, lerModo, listarModelos, type TransporteOllama } from './iaLocal'

const PEDIDO: PedidoIa = { systemPrompt: 's', userPrompt: 'u', maxTokens: 200, purpose: 'chat' }

function memoria() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

function transporte(modelos: string[] = ['gemma3:12b'], texto: unknown = 'olá'): TransporteOllama & { chat: ReturnType<typeof vi.fn> } {
  return {
    modelos: async () => JSON.stringify({ models: modelos.map((name) => ({ name })) }),
    chat: vi.fn(async () => JSON.stringify({ message: { content: texto } })),
  }
}

describe('modelos', () => {
  it('lista e prefere o modelo escolhido, se ainda existir', async () => {
    expect(await listarModelos(transporte(['a', 'b']))).toEqual(['a', 'b'])
    expect(escolherModelo(['a', 'b'], 'b')).toBe('b')
    expect(escolherModelo(['a', 'b'], 'apagado')).toBe('a')
    expect(escolherModelo([], null)).toBeNull()
  })
})

describe('criarIaLocal', () => {
  it('envia o pedido ao modelo e devolve o texto', async () => {
    const t = transporte()
    expect(await criarIaLocal(t, memoria())(PEDIDO)).toBe('olá')
    const corpo = JSON.parse(t.chat.mock.calls[0][0])
    expect(corpo).toMatchObject({ model: 'gemma3:12b', stream: false, options: { num_predict: 200 } })
    expect(corpo.messages).toEqual([{ role: 'system', content: 's' }, { role: 'user', content: 'u' }])
    expect(corpo).not.toHaveProperty('format')
  })

  it('pede JSON no cálculo de calorias', async () => {
    const t = transporte()
    await criarIaLocal(t, memoria())({ ...PEDIDO, purpose: 'calorias' })
    expect(JSON.parse(t.chat.mock.calls[0][0]).format).toBe('json')
  })

  it('usa o modelo guardado', async () => {
    const t = transporte(['a', 'b'])
    const s = memoria()
    guardarModelo(s, 'b')
    await criarIaLocal(t, s)(PEDIDO)
    expect(JSON.parse(t.chat.mock.calls[0][0]).model).toBe('b')
  })

  it('falha sem modelos ou com resposta vazia', async () => {
    await expect(criarIaLocal(transporte([]), memoria())(PEDIDO)).rejects.toThrow('nenhum modelo')
    await expect(criarIaLocal(transporte(['a'], '  '), memoria())(PEDIDO)).rejects.toThrow('vazia')
  })
})

describe('criarPedirIa', () => {
  const falha = vi.fn().mockRejectedValue(new Error('recusado'))

  it('usa o modelo local sem tocar na IA online', async () => {
    const online = vi.fn()
    expect(await criarPedirIa(async () => 'local', online, () => 'local+online')(PEDIDO)).toBe('local')
    expect(online).not.toHaveBeenCalled()
  })

  it('no modo só local, nunca envia para fora', async () => {
    const online = vi.fn()
    await expect(criarPedirIa(falha, online, () => 'local')(PEDIDO)).rejects.toThrow('Abre o Ollama')
    expect(online).not.toHaveBeenCalled()
  })

  it('só recorre à IA online se a pessoa o escolheu', async () => {
    expect(await criarPedirIa(falha, async () => 'online', () => 'local+online')(PEDIDO)).toBe('online')
  })

  it('o modo por defeito é só local', () => {
    const s = memoria()
    expect(lerModo(s)).toBe('local')
    guardarModo(s, 'local+online')
    expect(lerModo(s)).toBe('local+online')
    s.setItem('dv2:ia-modo', 'lixo')
    expect(lerModo(s)).toBe('local')
  })
})

describe('IaCard', () => {
  it('mostra o modelo e guarda a escolha do modo', async () => {
    const s = memoria()
    const mudar = vi.fn()
    render(<IaCard transporte={transporte()} storage={s} onMudarModo={mudar} />)
    expect(await screen.findByText('Ollama ligado, com gemma3:12b.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Só neste computador/ })).toBeChecked()
    await userEvent.setup().click(screen.getByRole('radio', { name: /IA online/ }))
    expect(lerModo(s)).toBe('local+online')
    expect(mudar).toHaveBeenCalledWith('local+online')
  })

  it('deixa escolher entre vários modelos', async () => {
    const s = memoria()
    render(<IaCard transporte={transporte(['a', 'b'])} storage={s} onMudarModo={vi.fn()} />)
    await userEvent.setup().selectOptions(await screen.findByLabelText('Modelo'), 'b')
    expect(s.getItem('dv2:ia-modelo')).toBe('b')
    expect(screen.getByText('Ollama ligado, com b.')).toBeInTheDocument()
  })

  it('avisa quando o Ollama está desligado e volta a verificar', async () => {
    const t = { modelos: vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(JSON.stringify({ models: [{ name: 'a' }] })), chat: vi.fn() }
    render(<IaCard transporte={t} storage={memoria()} onMudarModo={vi.fn()} />)
    expect(await screen.findByText(/não está a responder/)).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Verificar de novo' }))
    expect(await screen.findByText('Ollama ligado, com a.')).toBeInTheDocument()
  })
})
