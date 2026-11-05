import { useState, type FormEvent } from 'react'
import { mensagemDeErro } from './authErrors'

type Props = {
  onEntrar: (email: string, password: string) => Promise<void>
  onCriarConta?: (email: string, password: string) => Promise<void>
  onRecuperar?: (email: string) => Promise<void>
}

export function LoginForm({ onEntrar, onCriarConta, onRecuperar }: Props) {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [aEnviar, setAEnviar] = useState(false)

  async function executar(acao: () => Promise<void>) {
    setErro('')
    setAviso('')
    setAEnviar(true)
    try {
      await acao()
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setAEnviar(false)
    }
  }

  async function submeter(e: FormEvent) {
    e.preventDefault()
    if (modo === 'criar') {
      if (password.length < 6) {
        setErro('A palavra-passe deve ter pelo menos 6 caracteres.')
        return
      }
      if (password !== confirmar) {
        setErro('As palavras-passe não coincidem.')
        return
      }
      await executar(() => (onCriarConta as NonNullable<Props['onCriarConta']>)(email.trim(), password))
      return
    }
    await executar(() => onEntrar(email.trim(), password))
  }

  async function recuperar() {
    if (!email.trim()) {
      setAviso('')
      setErro('Escreve primeiro o teu email.')
      return
    }
    await executar(async () => {
      await (onRecuperar as NonNullable<Props['onRecuperar']>)(email.trim())
      setAviso('Se a conta existir, vais receber um email. O link abre no browser, onde podes definir a palavra-passe nova.')
    })
  }

  const criar = modo === 'criar'

  return (
    <form className="login" onSubmit={submeter}>
      <img src="./icon.png" alt="" width={56} height={56} className="login-icon" />
      <h1>Diário de Vida</h1>
      {onCriarConta ? (
        <div className="navegacao login-modos">
          <button type="button" className="separador" aria-pressed={!criar} onClick={() => { setModo('entrar'); setErro(''); setAviso('') }}>Entrar</button>
          <button type="button" className="separador" aria-pressed={criar} onClick={() => { setModo('criar'); setErro(''); setAviso('') }}>Criar conta</button>
        </div>
      ) : null}
      <label>
        Email
        <input name="email" type="email" autoComplete="email" spellCheck={false} autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Palavra-passe
        <input name="password" type="password" autoComplete={criar ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {criar ? (
        <label>
          Repetir palavra-passe
          <input name="confirmar" type="password" autoComplete="new-password" required value={confirmar} onChange={(e) => setConfirmar(e.target.value)} />
        </label>
      ) : null}
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      {aviso ? <p role="status" className="detalhe">{aviso}</p> : null}
      <button type="submit" disabled={aEnviar}>{aEnviar ? 'A processar…' : criar ? 'Criar conta' : 'Entrar'}</button>
      {!criar && onRecuperar ? <button type="button" className="ligacao" disabled={aEnviar} onClick={() => void recuperar()}>Esqueci-me da palavra-passe</button> : null}
    </form>
  )
}
