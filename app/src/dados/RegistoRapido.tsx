import { useState, type FormEvent } from 'react'
import type { DayData } from './dayStore'
import { interpretar } from './registoTexto'

type Props = {
  dia: DayData
  horaAgora?: () => string
  onGuardar: (patch: DayData) => void
}

// Uma linha para registar sem abrir secções. O que não for percebido não é gravado.
export function RegistoRapido({ dia, horaAgora, onGuardar }: Props) {
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState<{ descricao: string; antes: DayData } | null>(null)

  function submeter(e: FormEvent) {
    e.preventDefault()
    const r = interpretar(texto)
    if (!r) {
      setFeito(null)
      setErro('Não percebi. Experimenta: 80,5 kg · 2 copos · 35 min 2 km · almoço arroz 500 · dormi 23:30 7:15 · entrada 9:00')
      return
    }
    const patch = r.aplicar(dia, horaAgora?.())
    const antes = Object.fromEntries(Object.keys(patch).map((k) => [k, dia[k] ?? '']))
    onGuardar(patch)
    setFeito({ descricao: r.descricao, antes })
    setErro('')
    setTexto('')
  }

  return (
    <section className="registo-rapido" aria-label="Registo rápido">
      <form className="form-lista-curta" onSubmit={submeter}>
        <input name="registo" autoComplete="off" aria-label="Registo rápido" placeholder="Registo rápido: 80,5 kg · 2 copos · 35 min 2 km · almoço arroz 500" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button type="submit" className="secundario">Registar</button>
      </form>
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      {feito ? (
        <p role="status" className="detalhe">
          Registado: {feito.descricao}.{' '}
          <button
            type="button"
            className="ligacao"
            onClick={() => {
              onGuardar(feito.antes)
              setFeito(null)
            }}
          >Anular</button>
        </p>
      ) : null}
    </section>
  )
}
