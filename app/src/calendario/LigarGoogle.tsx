import { useState, type FormEvent } from 'react'

type Props = {
  ligado: boolean
  aLigar: boolean
  onLigar: (id: string, segredo: string) => void
  onDesligar: () => void
}

export function LigarGoogle({ ligado, aLigar, onLigar, onDesligar }: Props) {
  const [id, setId] = useState('')
  const [segredo, setSegredo] = useState('')
  const [aConfirmar, setAConfirmar] = useState(false)

  function submeter(e: FormEvent) {
    e.preventDefault()
    onLigar(id, segredo)
    setSegredo('')
  }

  if (ligado) {
    return (
      <section className="cartao">
        <h3>Google Calendar</h3>
        <p role="status"><strong>Ligado.</strong> Os eventos do teu calendário principal aparecem aqui, e os novos são criados lá.</p>
        {aConfirmar ? (
          <div className="acoes">
            <span>Desligar? Os eventos continuam no Google.</span>
            <button type="button" className="secundario" onClick={onDesligar}>Sim, desligar</button>
            <button type="button" className="secundario" onClick={() => setAConfirmar(false)}>Não</button>
          </div>
        ) : <button type="button" className="sugestao" onClick={() => setAConfirmar(true)}>Desligar</button>}
      </section>
    )
  }
  return (
    <section className="cartao">
      <h3>Ligar o Google Calendar</h3>
      <p className="detalhe">Cola aqui a credencial que criaste na Google Cloud. Depois, o navegador abre para autorizares na conta Google. A credencial e o acesso ficam cifrados neste computador, e cada conta liga o seu calendário.</p>
      <form className="form-campos" onSubmit={submeter}>
        <label className="campo-inteiro">ID do cliente<input name="google-id" autoComplete="off" spellCheck={false} value={id} onChange={(e) => setId(e.target.value)} /></label>
        <label className="campo-inteiro">Segredo do cliente<input name="google-segredo" type="password" autoComplete="off" value={segredo} onChange={(e) => setSegredo(e.target.value)} /></label>
        <button type="submit" className="secundario campo-inteiro" disabled={aLigar || !id.trim() || !segredo.trim()}>{aLigar ? 'À espera da autorização no navegador…' : 'Ligar'}</button>
      </form>
    </section>
  )
}
