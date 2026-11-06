import { useState } from 'react'
import type { KeyValue } from '../dados/dayStore'
import { TAMANHOS, aplicarTamanho, guardarTamanho, lerTamanho, type Tamanho } from './aparencia'

export function AparenciaCard({ storage }: { storage: KeyValue }) {
  const [tamanho, setTamanho] = useState<Tamanho>(() => lerTamanho(storage))

  function mudar(t: Tamanho) {
    setTamanho(t)
    guardarTamanho(storage, t)
    aplicarTamanho(t, document.documentElement)
  }

  return (
    <section className="cartao">
      <h3>Tamanho do texto</h3>
      <div className="acoes" role="group" aria-label="Tamanho do texto">
        {TAMANHOS.map((t) => (
          <button type="button" key={t.id} className="separador" aria-pressed={tamanho === t.id} onClick={() => mudar(t.id)}>{t.nome}</button>
        ))}
      </div>
      <p className="detalhe">Fica guardado neste computador.</p>
    </section>
  )
}
