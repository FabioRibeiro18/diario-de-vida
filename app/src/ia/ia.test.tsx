import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { KeyValue } from '../dados/dayStore'
import { ChatPage } from './ChatPage'
import { calcularCalorias, carregarChat, contextoDoDia, extrairJson, guardarChat, mensagemErroIa, montarPromptChat, type MensagemChat, type PedirIa } from './ia'

function memoria(): KeyValue {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }
}

describe('extrairJson', () => {
  it('lê JSON direto, com markdown ou no meio de texto', () => {
    expect(extrairJson('{"a":1}')).toEqual({ a: 1 })
    expect(extrairJson('```json\n{"a":1}\n```')).toEqual({ a: 1 })
    expect(extrairJson('Aqui está: {"a":1} pronto')).toEqual({ a: 1 })
    expect(() => extrairJson('sem json')).toThrow()
  })
})

describe('calcularCalorias', () => {
  const resposta = '{"calorias":200,"calorias_alto":250,"proteina":10,"carbo":20,"gordura":5}'

  it('usa o valor alto, como a app antiga', async () => {
    const r = await calcularCalorias('Arroz', vi.fn().mockResolvedValue(resposta), memoria())
    expect(r).toEqual({ kcal: 250, proteina: 10, carbo: 20, gordura: 5 })
  })

  it('não repete o pedido para o mesmo alimento', async () => {
    const pedir = vi.fn().mockResolvedValue(resposta)
    const s = memoria()
    await calcularCalorias('Arroz', pedir, s)
    await calcularCalorias(' arroz ', pedir, s)
    expect(pedir).toHaveBeenCalledTimes(1)
  })

  it('rejeita respostas sem calorias e não as guarda', async () => {
    const pedir = vi.fn().mockResolvedValue('{"calorias":"muitas"}')
    const s = memoria()
    await expect(calcularCalorias('Arroz', pedir, s)).rejects.toThrow('à mão')
    expect(s.getItem('dv2:kcal-cache')).toBeNull()
  })
})

describe('mensagens de erro', () => {
  it('explica cada caso', () => {
    expect(mensagemErroIa(429, '')).toContain('Limite diário')
    expect(mensagemErroIa(401, '')).toContain('Entra novamente')
    expect(mensagemErroIa(403, '')).toContain('autorizada')
    expect(mensagemErroIa(0, '')).toContain('internet')
  })
})

describe('prompt do chat', () => {
  it('envia só totais, sem notas nem diário', () => {
    const c = contextoDoDia({ waterCount: 3, weight: '80', bedtime: '23:00', waketime: '07:00', journalEntry: 'SEGREDO', workNotes: 'SEGREDO', meals: { lunch: [{ name: 'Arroz', cal: 500 }] } })
    expect(c).toContain('água: 3/8 copos')
    expect(c).toContain('peso: 80 kg')
    expect(c).toContain('sono: 8.0h')
    expect(c).toContain('500 kcal')
    expect(c).not.toContain('SEGREDO')
    expect(c).not.toContain('Arroz')
  })

  it('limita o histórico e exclui erros', () => {
    const msgs: MensagemChat[] = Array.from({ length: 20 }, (_, i) => ({ role: 'user', text: `m${i}`, at: i }))
    msgs.push({ role: 'assistant', text: 'ERRO', error: true, at: 99 })
    const p = montarPromptChat(msgs, 'ctx')
    expect(p).toContain('m19')
    expect(p).not.toContain('m7\n')
    expect(p).not.toContain('ERRO')
  })

  it('guarda a conversa por conta e limita o tamanho', () => {
    const s = memoria()
    guardarChat(s, 'a', Array.from({ length: 50 }, (_, i) => ({ role: 'user', text: `${i}`, at: i })))
    expect(carregarChat(s, 'a')).toHaveLength(40)
    expect(carregarChat(s, 'b')).toEqual([])
    s.setItem('dv2:c:chat', '{partido')
    expect(carregarChat(s, 'c')).toEqual([])
  })
})

describe('ChatPage', () => {
  const montar = (pedir: PedirIa, storage = memoria()) => {
    render(<ChatPage uid="u" storage={storage} pedir={pedir} contexto={() => 'ctx'} aviso="Fica aqui" />)
    return { user: userEvent.setup(), campo: screen.getByRole('textbox', { name: 'Mensagem' }), storage }
  }

  it('envia com Enter e mostra a resposta, sem interpretar HTML', async () => {
    const pedir = vi.fn().mockResolvedValue('**Olá** <img src=x onerror="window.__xss=1">')
    const { user, campo } = montar(pedir)
    await user.type(campo, 'Bom dia{Enter}')
    expect(await screen.findByText('Olá')).toBeInTheDocument()
    expect(screen.getByText('Bom dia')).toBeInTheDocument()
    expect(document.querySelector('.chat-log img')).toBeNull()
    expect(campo).toHaveValue('')
    expect(pedir.mock.calls[0][0].userPrompt).toContain('ctx')
  })

  it('Shift+Enter não envia', async () => {
    const pedir = vi.fn()
    const { user, campo } = montar(pedir)
    await user.type(campo, 'a{Shift>}{Enter}{/Shift}b')
    expect(pedir).not.toHaveBeenCalled()
    expect(campo).toHaveValue('a\nb')
  })

  it('mostra o erro como mensagem e mantém a pergunta', async () => {
    const { user, campo } = montar(vi.fn().mockRejectedValue(new Error('Limite diário.')))
    await user.type(campo, 'Oi{Enter}')
    expect(await screen.findByText(/Limite diário/)).toBeInTheDocument()
    expect(screen.getByText('Oi')).toBeInTheDocument()
  })

  it('limpar pede confirmação', async () => {
    const s = memoria()
    guardarChat(s, 'u', [{ role: 'user', text: 'Antiga', at: 1 }])
    const { user } = montar(vi.fn(), s)
    await user.click(screen.getByRole('button', { name: 'Limpar conversa' }))
    expect(screen.getByText('Antiga')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar limpeza' }))
    await waitFor(() => expect(screen.queryByText('Antiga')).toBeNull())
    expect(carregarChat(s, 'u')).toEqual([])
  })
})
