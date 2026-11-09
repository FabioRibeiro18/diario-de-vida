import { useState, type FormEvent } from 'react'
import type { Local } from './tempo'

type Props = {
  atual: Local
  procurar: (termo: string) => Promise<Local[]>
  onGuardar: (local: Local) => Promise<void>
}

const nomeCompleto = (l: Local) => (l.detalhe ? `${l.nome}, ${l.detalhe}` : l.nome)

// Definição: a localidade do cartão do tempo na página Dia.
export function TempoLocalCard({ atual, procurar, onGuardar }: Props) {
  const [termo, setTermo] = useState('')
  const [resultados, setResultados] = useState<Local[] | null>(null)
  const [aProcurar, setAProcurar] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  async function pesquisar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setAviso('')
    setAProcurar(true)
    try {
      setResultados(await procurar(termo))
    } catch {
      setErro('Não foi possível procurar agora. Tenta outra vez.')
    } finally {
      setAProcurar(false)
    }
  }

  async function escolher(l: Local) {
    setErro('')
    try {
      await onGuardar(l)
      setResultados(null)
      setTermo('')
      setAviso(`Guardado: ${nomeCompleto(l)}`)
    } catch {
      setErro('Não foi possível guardar a localidade. Nada mudou.')
    }
  }

  return (
    <section className="cartao" aria-label="Localidade do tempo">
      <h3>Tempo</h3>
      <p className="vazio">Localidade: <strong>{nomeCompleto(atual)}</strong></p>
      <form className="tempo-procura" onSubmit={(e) => void pesquisar(e)}>
        <input type="search" aria-label="Procurar localidade" placeholder="Ex.: Porto, Braga, Faro" value={termo} onChange={(e) => setTermo(e.target.value)} />
        <button type="submit" className="secundario" disabled={aProcurar || termo.trim().length < 2}>{aProcurar ? 'A procurar…' : 'Procurar'}</button>
      </form>
      {resultados !== null ? (
        resultados.length ? (
          <ul className="tempo-resultados">
            {resultados.map((l) => (
              <li key={`${l.latitude},${l.longitude}`}>
                <button type="button" className="painel-linha" onClick={() => void escolher(l)}>
                  <span>{l.nome}</span>
                  {l.detalhe ? <small>{l.detalhe}</small> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="vazio">Nenhuma localidade encontrada.</p>
      ) : null}
      {aviso ? <p className="vazio" role="status">{aviso}</p> : null}
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
    </section>
  )
}
