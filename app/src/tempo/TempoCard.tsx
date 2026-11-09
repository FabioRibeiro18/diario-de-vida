import { useEffect, useState } from 'react'
import { descreverCodigo, graus, nomeDia, type Tempo } from './tempo'

type Props = { hoje: string; local: string; carregar: () => Promise<Tempo> }

// Volta a pedir de 30 em 30 minutos enquanto a app está aberta.
const INTERVALO = 30 * 60 * 1000

export function TempoCard({ hoje, local, carregar }: Props) {
  const [tempo, setTempo] = useState<Tempo | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [pedido, setPedido] = useState({ carregar, hoje })
  if (pedido.carregar !== carregar || pedido.hoje !== hoje) {
    setPedido({ carregar, hoje })
    setTempo(null)
  }

  useEffect(() => {
    let vivo = true
    const pedir = () => carregar().then((t) => {
      if (vivo) { setTempo(t); setFalhou(false) }
    }).catch(() => {
      if (vivo) setFalhou(true)
    })
    void pedir()
    const id = window.setInterval(() => void pedir(), INTERVALO)
    return () => {
      vivo = false
      window.clearInterval(id)
    }
  }, [carregar, hoje])

  const agora = tempo ? descreverCodigo(tempo.agora.codigo) : null
  const hojeTempo = tempo?.dias.find((d) => d.data === hoje)

  return (
    <section className="cartao tempo" aria-label={`Tempo em ${local}`}>
      <h3>Tempo · {local}</h3>
      {tempo && agora ? (
        <>
          <div className="tempo-agora">
            <span className="tempo-icone" aria-hidden="true">{agora.icone}</span>
            <div>
              <p className="valor"><strong>{graus(tempo.agora.temperatura)}</strong> <small>{agora.texto}</small></p>
              <small>
                Sensação {graus(tempo.agora.sensacao)} · vento {Math.round(tempo.agora.vento)} km/h
                {hojeTempo ? ` · ${graus(hojeTempo.min)} a ${graus(hojeTempo.max)}` : ''}
                {hojeTempo?.chuva ? ` · chuva ${hojeTempo.chuva}%` : ''}
              </small>
            </div>
          </div>
          <ol className="tempo-dias">
            {tempo.dias.filter((d) => d.data > hoje).slice(0, 3).map((d) => {
              const desc = descreverCodigo(d.codigo)
              return (
                <li key={d.data} title={desc.texto}>
                  <span>{nomeDia(d.data, hoje)}</span>
                  <span aria-label={desc.texto}>{desc.icone}</span>
                  <small>{graus(d.min)} / {graus(d.max)}</small>
                  {d.chuva ? <small className="tempo-chuva">{d.chuva}%</small> : null}
                </li>
              )
            })}
          </ol>
        </>
      ) : (
        <p className="vazio">{falhou ? 'Sem ligação ao tempo de momento.' : 'A carregar…'}</p>
      )}
    </section>
  )
}
