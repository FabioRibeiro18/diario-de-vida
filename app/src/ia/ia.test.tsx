import { lerPedidoCompra } from './comprasChat'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { KeyValue } from '../dados/dayStore'
import { ChatPage } from './ChatPage'
import { lerConversas } from './conversas'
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
    expect(c).toContain('água: 3/15 copos')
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
    expect(screen.getByText('Bom dia', { selector: '.chat-msg' })).toBeInTheDocument()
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
    expect(screen.getByText('Oi', { selector: '.chat-msg' })).toBeInTheDocument()
  })

  it('a conversa antiga passa para a lista e apagar pede confirmação', async () => {
    const s = memoria()
    guardarChat(s, 'u', [{ role: 'user', text: 'Antiga', at: 1 }])
    const { user } = montar(vi.fn(), s)
    expect(screen.getByRole('button', { name: 'Antiga' })).toHaveAttribute('aria-current', 'true')
    await user.click(screen.getByRole('button', { name: 'Apagar conversa' }))
    expect(screen.getAllByText('Antiga').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Confirmar: apagar' }))
    await waitFor(() => expect(screen.queryByText('Antiga')).toBeNull())
    expect(lerConversas(s, 'u')).toEqual([])
  })

  it('guarda várias conversas e retoma-as', async () => {
    const pedir = vi.fn().mockResolvedValue('Resposta')
    const { user, campo, storage } = montar(pedir)
    await user.type(campo, 'Primeira pergunta{Enter}')
    await screen.findByText('Resposta')
    await user.click(screen.getByRole('button', { name: 'Nova conversa' }))
    expect(screen.queryByText('Resposta')).toBeNull()
    await user.type(campo, 'Segunda pergunta{Enter}')
    await screen.findByText('Resposta')
    expect(pedir.mock.calls[1][0].userPrompt).not.toContain('Primeira pergunta')
    await user.click(screen.getByRole('button', { name: 'Primeira pergunta' }))
    expect(screen.queryByText('Segunda pergunta', { selector: '.chat-msg' })).toBeNull()
    expect(screen.getByText('Primeira pergunta', { selector: '.chat-msg' })).toBeInTheDocument()
    expect(lerConversas(storage, 'u').map((c) => c.titulo)).toEqual(['Segunda pergunta', 'Primeira pergunta'])
  })

  it('a resposta fica na conversa certa se mudares a meio', async () => {
    let responder: (t: string) => void = () => {}
    const pedir = vi.fn(() => new Promise<string>((r) => { responder = r }))
    const { user, campo, storage } = montar(pedir)
    await user.type(campo, 'Lenta{Enter}')
    await user.click(screen.getByRole('button', { name: 'Nova conversa' }))
    responder('Chegou')
    await waitFor(() => expect(lerConversas(storage, 'u')[0].mensagens).toHaveLength(2))
    expect(screen.queryByText('Chegou')).toBeNull()
  })

  it('dá um nome à IA e diz-lho no pedido', async () => {
    const pedir = vi.fn().mockResolvedValue('Olá')
    const { user, campo } = montar(pedir)
    await user.click(screen.getByRole('button', { name: 'Dar nome' }))
    await user.type(screen.getByRole('textbox', { name: 'Nome da IA' }), 'Nora')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('heading', { name: 'Nora' })).toBeInTheDocument()
    await user.type(campo, 'Oi{Enter}')
    await screen.findByText('Olá')
    expect(pedir.mock.calls[0][0].systemPrompt).toContain('Chamas-te Nora.')
  })

  it('adiciona à lista quando lhe pedem, com Anular, e não conversa nesse caso', async () => {
    const anular = vi.fn()
    const adicionar = vi.fn(async () => anular)
    const pedir = vi.fn().mockResolvedValue('{"itens":[{"nome":"leite","qty":"2","loja":"Continente"},{"nome":"caviar"}]}')
    render(<ChatPage uid="u" storage={memoria()} pedir={pedir} contexto={() => 'ctx'} aviso="" adicionarCompras={adicionar} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Mensagem' }), 'adiciona 2 de leite à lista do Continente{Enter}')
    expect(await screen.findByText(/Adicionei à lista de compras: leite \(2\) · Continente\./)).toBeInTheDocument()
    expect(adicionar).toHaveBeenCalledWith([{ nome: 'leite', qty: '2', loja: 'Continente' }])
    await user.click(screen.getByRole('button', { name: 'Anular' }))
    expect(anular).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/Anulei/)).toBeInTheDocument()
  })

  it('descarta produtos, lojas e quantidades que não estão no pedido', async () => {
    const pedir = vi.fn().mockResolvedValue('{"itens":[{"nome":"leite","qty":"2","loja":"Continente"},{"nome":"pão","qty":"1","loja":"Mercadona"},{"nome":"iogurtes","qty":"3","loja":"Lidl"}]}')
    expect(await lerPedidoCompra('acrescenta à lista 3 iogurtes, pão da Mercadona', pedir)).toEqual([
      { nome: 'pão', qty: '', loja: 'Mercadona' },
      { nome: 'iogurtes', qty: '3', loja: '' },
    ])
  })

  it('não mexe na lista se não perceber o pedido, e conversa quando não é um pedido', async () => {
    const adicionar = vi.fn(async () => vi.fn())
    const pedir = vi.fn().mockResolvedValueOnce('{"itens":[{"nome":"caviar"}]}').mockResolvedValue('Resposta normal')
    render(<ChatPage uid="u" storage={memoria()} pedir={pedir} contexto={() => 'ctx'} aviso="" adicionarCompras={adicionar} />)
    const user = userEvent.setup()
    const campo = screen.getByRole('textbox', { name: 'Mensagem' })
    await user.type(campo, 'adiciona coisas à lista{Enter}')
    expect(await screen.findByText(/A lista não foi alterada/)).toBeInTheDocument()
    expect(adicionar).not.toHaveBeenCalled()
    await user.type(campo, 'como está o tempo{Enter}')
    expect(await screen.findByText('Resposta normal')).toBeInTheDocument()
    expect(adicionar).not.toHaveBeenCalled()
  })
})
