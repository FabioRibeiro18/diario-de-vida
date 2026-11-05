import { useRef, useState, type FormEvent } from 'react'
import type { DayData } from './dayStore'
import { INTENSIDADES, novoExercicio } from './trabalho'

type Item = Record<string, unknown>

function itens(dia: DayData): Item[] {
  return Array.isArray(dia.exercises) ? dia.exercises.filter((x) => x && typeof x === 'object') : []
}

export function ExercicioCard({ dia, onGuardar }: { dia: DayData; onGuardar: (patch: DayData) => void }) {
  const lista = itens(dia)
  const [nome, setNome] = useState('')
  const [minutos, setMinutos] = useState('')
  const [intensidade, setIntensidade] = useState(INTENSIDADES[1])
  const [removido, setRemovido] = useState<{ indice: number; item: Item } | null>(null)
  const campoNome = useRef<HTMLInputElement>(null)

  function submeter(e: FormEvent) {
    e.preventDefault()
    const novo = novoExercicio(nome, minutos, intensidade)
    if (!novo) {
      campoNome.current?.focus()
      return
    }
    onGuardar({ exercises: [...lista, novo] })
    setRemovido(null)
    setNome('')
    setMinutos('')
    campoNome.current?.focus()
  }

  function anular() {
    if (!removido) return
    onGuardar({ exercises: [...lista.slice(0, removido.indice), removido.item, ...lista.slice(removido.indice)] })
    setRemovido(null)
  }

  return (
    <section className="cartao">
      <h3>Exercício</h3>
      <div aria-live="polite" className="refeicoes-aviso">
        {removido ? (
          <>
            <span>Removido: {String(removido.item.name ?? '')}</span>
            <button type="button" className="secundario" onClick={anular}>Anular</button>
          </>
        ) : null}
      </div>
      {lista.length ? (
        <ul className="itens">
          {lista.map((item, i) => {
            const nomeItem = String(item.name ?? '')
            const min = Number.parseInt(String(item.duration), 10)
            return (
              <li key={`${nomeItem}-${i}`}>
                <span className="item-nome">{nomeItem}</span>
                <small>{min > 0 ? `${min} min` : ''}{typeof item.intensity === 'string' && item.intensity ? ` · ${item.intensity}` : ''}</small>
                <button
                  type="button"
                  className="remover"
                  aria-label={`Remover ${nomeItem}`}
                  onClick={() => {
                    onGuardar({ exercises: lista.filter((_, j) => j !== i) })
                    setRemovido({ indice: i, item })
                  }}
                >×</button>
              </li>
            )
          })}
        </ul>
      ) : <p className="vazio">Sem exercícios registados.</p>}
      <form className="form-campos" onSubmit={submeter}>
        <label className="campo-inteiro">Exercício<input ref={campoNome} name="exercicio" autoComplete="off" placeholder="Por exemplo, corrida…" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
        <label>Minutos<input name="minutos" type="number" min="0" inputMode="numeric" autoComplete="off" value={minutos} onChange={(e) => setMinutos(e.target.value)} /></label>
        <label>
          Intensidade
          <select name="intensidade" value={intensidade} onChange={(e) => setIntensidade(e.target.value)}>
            {INTENSIDADES.map((i) => <option key={i}>{i}</option>)}
          </select>
        </label>
        <button type="submit" className="secundario campo-inteiro">Adicionar exercício</button>
      </form>
    </section>
  )
}
