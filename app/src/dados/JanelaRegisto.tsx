import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { EXEMPLOS_REGISTO } from './registoTexto'

export type Canal = {
  enviar: (texto: string) => void
  anular: () => void
  fechar: () => void
  // devolve a função para deixar de ouvir
  aoResultado: (f: (r: { ok: boolean; mensagem: string }) => void) => () => void
}

const SEM_RESPOSTA_MS = 3000
const FECHAR_MS = 5000

// A janela pequena do atalho do Windows. Não grava nada: pede à janela principal,
// que é quem tem a fila de envio dos dados do dia. Duas filas iriam pisar-se.
export function JanelaRegisto({ canal }: { canal: Canal }) {
  const [texto, setTexto] = useState('')
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const fecho = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    const parar = canal.aoResultado((r) => {
      clearTimeout(espera.current)
      setMensagem({ ok: r.ok, texto: r.mensagem })
      if (r.ok) {
        setTexto('')
        clearTimeout(fecho.current)
        fecho.current = setTimeout(canal.fechar, FECHAR_MS)
      }
    })
    const focar = () => {
      setMensagem(null)
      campo.current?.focus()
    }
    window.addEventListener('focus', focar)
    campo.current?.focus()
    return () => {
      parar()
      window.removeEventListener('focus', focar)
      clearTimeout(espera.current)
      clearTimeout(fecho.current)
    }
  }, [canal])

  function submeter(e: FormEvent) {
    e.preventDefault()
    if (!texto.trim()) return
    clearTimeout(fecho.current)
    setMensagem(null)
    espera.current = setTimeout(() => setMensagem({ ok: false, texto: 'A janela principal não respondeu. Abre a app e confirma que tens sessão iniciada.' }), SEM_RESPOSTA_MS)
    canal.enviar(texto)
  }

  function tecla(e: KeyboardEvent) {
    if (e.key === 'Escape') canal.fechar()
  }

  return (
    <main className="janela-registo" onKeyDown={tecla}>
      <form onSubmit={submeter}>
        <input ref={campo} name="registo" autoComplete="off" aria-label="Registo rápido" placeholder={EXEMPLOS_REGISTO} value={texto} onChange={(e) => { setTexto(e.target.value); setMensagem(null) }} />
      </form>
      {mensagem ? (
        <p role="status" className={mensagem.ok ? 'detalhe' : 'erro'}>
          {mensagem.texto}{' '}
          {mensagem.ok ? <button type="button" className="ligacao" onClick={() => { clearTimeout(fecho.current); setMensagem(null); canal.anular() }}>Anular</button> : null}
        </p>
      ) : <p className="detalhe">Enter para registar · Esc para fechar</p>}
    </main>
  )
}
