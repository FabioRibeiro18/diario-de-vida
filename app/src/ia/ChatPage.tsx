import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { KeyValue } from '../dados/dayStore'
import { PROMPT_CHAT, carregarChat, guardarChat, montarPromptChat, type MensagemChat, type PedirIa } from './ia'

type Props = {
  uid: string
  storage: KeyValue
  pedir: PedirIa
  contexto: () => string
}

// Mostra **negrito** sem interpretar HTML vindo da IA.
function comNegrito(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
    parte.startsWith('**') && parte.endsWith('**') && parte.length > 4 ? <strong key={i}>{parte.slice(2, -2)}</strong> : parte,
  )
}

export function ChatPage({ uid, storage, pedir, contexto }: Props) {
  const [mensagens, setMensagens] = useState(() => carregarChat(storage, uid))
  const [texto, setTexto] = useState('')
  const [aPensar, setAPensar] = useState(false)
  const [confirmarLimpar, setConfirmarLimpar] = useState(false)
  const fim = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: 'nearest' })
  }, [mensagens, aPensar])

  function atualizar(novas: MensagemChat[]) {
    setMensagens(novas)
    guardarChat(storage, uid, novas)
  }

  async function enviar(e?: FormEvent) {
    e?.preventDefault()
    const limpo = texto.trim()
    if (!limpo || aPensar) return
    const comPergunta: MensagemChat[] = [...mensagens, { role: 'user', text: limpo, at: Date.now() }]
    atualizar(comPergunta)
    setTexto('')
    setConfirmarLimpar(false)
    setAPensar(true)
    try {
      const resposta = await pedir({
        systemPrompt: PROMPT_CHAT,
        userPrompt: montarPromptChat(comPergunta, contexto()),
        maxTokens: 1400,
        purpose: 'chat',
      })
      atualizar([...comPergunta, { role: 'assistant', text: resposta.trim(), at: Date.now() }])
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tenta de novo.'
      atualizar([...comPergunta, { role: 'assistant', text: `Não foi possível responder. ${msg}`, error: true, at: Date.now() }])
    } finally {
      setAPensar(false)
    }
  }

  function teclas(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void enviar()
    }
  }

  function limpar() {
    if (!confirmarLimpar) {
      setConfirmarLimpar(true)
      return
    }
    atualizar([])
    setConfirmarLimpar(false)
  }

  return (
    <section className="chat">
      <div className="chat-topo">
        <h2>Chat IA</h2>
        {mensagens.length ? (
          <button type="button" className="secundario" onClick={limpar}>{confirmarLimpar ? 'Confirmar limpeza' : 'Limpar conversa'}</button>
        ) : null}
      </div>
      <p className="detalhe">As mensagens e os totais de hoje (água, peso, sono e calorias) são enviados a um serviço de IA externo. Notas e diário não são enviados.</p>

      <div className="chat-log">
        {mensagens.length === 0 ? <p className="vazio">Pergunta o que quiseres sobre a tua rotina.</p> : null}
        {mensagens.map((m, i) => (
          <div key={`${m.at}-${i}`} className={`chat-msg chat-${m.role}${m.error ? ' chat-erro' : ''}`}>{comNegrito(m.text)}</div>
        ))}
        <div ref={fim} />
      </div>

      <p role="status" className="detalhe chat-estado">{aPensar ? 'A pensar…' : ''}</p>

      <form className="chat-form" onSubmit={enviar}>
        <textarea
          name="mensagem"
          rows={2}
          autoComplete="off"
          aria-label="Mensagem"
          placeholder="Escreve a tua mensagem…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={teclas}
        />
        <button type="submit" disabled={aPensar}>Enviar</button>
      </form>
    </section>
  )
}
