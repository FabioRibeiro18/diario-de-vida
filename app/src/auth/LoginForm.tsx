import { useState, type FormEvent } from 'react'
import { mensagemDeErro } from './authErrors'

type Props = {
  onEntrar: (email: string, password: string) => Promise<void>
}

export function LoginForm({ onEntrar }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [erro, setErro] = useState('')
  const [aEntrar, setAEntrar] = useState(false)

  async function submeter(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setAEntrar(true)
    try {
      await onEntrar(email.trim(), password)
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setAEntrar(false)
    }
  }

  return (
    <form className="login" onSubmit={submeter}>
      <img src="./icon.png" alt="" width={56} height={56} className="login-icon" />
      <h1>Diário de Vida</h1>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" spellCheck={false} autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Palavra-passe
        <input name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <button type="submit" disabled={aEntrar}>{aEntrar ? 'A entrar…' : 'Entrar'}</button>
    </form>
  )
}
