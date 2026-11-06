import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { KeyValue } from '../dados/dayStore'
import { conversaCom, guardarConversas, guardarNomeIa, lerConversas, lerNomeIa, novaMensagem, promptComNome, type Conversa } from './conversas'
import { descreverAdicionados, lerPedidoCompra, pedeParaAdicionar, type PedidoCompra } from './comprasChat'
import { montarPromptChat, type MensagemChat, type PedirIa } from './ia'

type Props = {
  uid: string
  storage: KeyValue
  pedir: PedirIa
  contexto: () => string
  aviso: string
  // devolve como desfazer; sem esta função, o chat só conversa
  adicionarCompras?: (itens: PedidoCompra[]) => Promise<() => void>
  // null: o pedido não é sobre a despensa
  registarGasto?: (texto: string) => Promise<{ resposta: string; desfazer?: () => void } | null>
}

// Mostra **negrito** sem interpretar HTML vindo da IA.
function comNegrito(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
    parte.startsWith('**') && parte.endsWith('**') && parte.length > 4 ? <strong key={i}>{parte.slice(2, -2)}</strong> : parte,
  )
}

export function ChatPage({ uid, storage, pedir, contexto, aviso, adicionarCompras, registarGasto }: Props) {
  const [conversas, setConversas] = useState(() => lerConversas(storage, uid))
  const [ativa, setAtiva] = useState<string | null>(() => conversas[0]?.id ?? null)
  const [nomeIa, setNomeIa] = useState(() => lerNomeIa(storage, uid))
  const [aEditarNome, setAEditarNome] = useState(false)
  const [texto, setTexto] = useState('')
  const [aPensar, setAPensar] = useState(false)
  const [confirmarApagar, setConfirmarApagar] = useState(false)
  const [desfazer, setDesfazer] = useState<{ id: string; fazer: () => void } | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  // a resposta pode chegar depois de mudares de conversa: escreve sempre na lista mais recente
  const lista = useRef(conversas)

  const mensagens = conversas.find((c) => c.id === ativa)?.mensagens ?? []

  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: 'nearest' })
  }, [conversas, ativa, aPensar])

  function gravar(novas: Conversa[]) {
    lista.current = novas
    setConversas(novas)
    guardarConversas(storage, uid, novas)
  }

  function escreverEm(id: string, msgs: MensagemChat[]) {
    const atual = lista.current.find((c) => c.id === id)
    gravar([conversaCom(id, atual?.titulo, msgs), ...lista.current.filter((c) => c.id !== id)])
  }

  async function enviar(e?: FormEvent) {
    e?.preventDefault()
    const limpo = texto.trim()
    if (!limpo || aPensar) return
    const id = ativa ?? crypto.randomUUID()
    const comPergunta: MensagemChat[] = [...mensagens, novaMensagem('user', limpo)]
    setAtiva(id)
    escreverEm(id, comPergunta)
    setTexto('')
    setConfirmarApagar(false)
    setAPensar(true)
    setDesfazer(null)
    try {
      const gasto = registarGasto ? await registarGasto(limpo) : null
      if (gasto) {
        escreverEm(id, [...comPergunta, novaMensagem('assistant', gasto.resposta)])
        if (gasto.desfazer) setDesfazer({ id, fazer: gasto.desfazer })
        return
      }
      if (adicionarCompras && pedeParaAdicionar(limpo)) {
        const itens = await lerPedidoCompra(limpo, pedir)
        if (!itens.length) {
          escreverEm(id, [...comPergunta, novaMensagem('assistant', 'Não percebi que produtos queres adicionar. A lista não foi alterada.')])
          return
        }
        const fazer = await adicionarCompras(itens)
        escreverEm(id, [...comPergunta, novaMensagem('assistant', `Adicionei à lista de compras: ${descreverAdicionados(itens)}.`)])
        setDesfazer({ id, fazer })
        return
      }
      const resposta = await pedir({
        systemPrompt: promptComNome(nomeIa),
        userPrompt: montarPromptChat(comPergunta, contexto()),
        maxTokens: 1400,
        purpose: 'chat',
      })
      escreverEm(id, [...comPergunta, novaMensagem('assistant', resposta.trim())])
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tenta de novo.'
      escreverEm(id, [...comPergunta, novaMensagem('assistant', `Não foi possível responder. ${msg}`, true)])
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

  function apagar() {
    if (!confirmarApagar) {
      setConfirmarApagar(true)
      return
    }
    const restantes = lista.current.filter((c) => c.id !== ativa)
    gravar(restantes)
    setAtiva(restantes[0]?.id ?? null)
    setConfirmarApagar(false)
  }

  function abrirConversa(id: string | null) {
    setAtiva(id)
    setConfirmarApagar(false)
  }

  return (
    <div className="chat-pagina">
      <aside className="chat-conversas" aria-label="Conversas">
        <button type="button" className="secundario" onClick={() => abrirConversa(null)}>Nova conversa</button>
        <ul>
          {conversas.map((c) => (
            <li key={c.id}>
              <button type="button" className="chat-conversa" aria-current={c.id === ativa ? 'true' : undefined} onClick={() => abrirConversa(c.id)}>{c.titulo}</button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="chat">
        <div className="chat-topo">
          {aEditarNome ? (
            <form
              className="form-lista-curta"
              onSubmit={(e) => {
                e.preventDefault()
                guardarNomeIa(storage, uid, nomeIa)
                setNomeIa(nomeIa.trim())
                setAEditarNome(false)
              }}
            >
              <input name="nome-ia" autoComplete="off" maxLength={30} aria-label="Nome da IA" placeholder="Nome da IA…" value={nomeIa} onChange={(e) => setNomeIa(e.target.value)} />
              <button type="submit" className="secundario">Guardar</button>
            </form>
          ) : (
            <div className="chat-nome">
              <h2>{nomeIa || 'Chat IA'}</h2>
              <button type="button" className="ligacao" onClick={() => setAEditarNome(true)}>{nomeIa ? 'Mudar nome' : 'Dar nome'}</button>
            </div>
          )}
          {mensagens.length ? (
            <button type="button" className="secundario" onClick={apagar}>{confirmarApagar ? 'Confirmar: apagar' : 'Apagar conversa'}</button>
          ) : null}
        </div>
        <p className="detalhe">{aviso}</p>

        <div className="chat-log">
          {mensagens.length === 0 ? <p className="vazio">Pergunta o que quiseres sobre a tua rotina.</p> : null}
          {mensagens.map((m, i) => (
            <div key={`${m.at}-${i}`} className={`chat-msg chat-${m.role}${m.error ? ' chat-erro' : ''}`}>{comNegrito(m.text)}</div>
          ))}
          {desfazer && desfazer.id === ativa ? (
            <button
              type="button"
              className="secundario chat-anular"
              onClick={() => {
                desfazer.fazer()
                setDesfazer(null)
                escreverEm(desfazer.id, [...mensagens, novaMensagem('assistant', 'Anulei. A lista voltou ao que estava.')])
              }}
            >Anular</button>
          ) : null}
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
    </div>
  )
}
