import { useEffect, useRef, useState, type FormEvent } from 'react'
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

// Guarda sozinho ao parar de escrever e ao sair do campo, para o texto não se perder.
export function CampoDiario({ rotulo, valor, onGuardar, linhas = 3, esperaMs = 800 }: {
  rotulo: string
  valor: string
  onGuardar: (texto: string) => void
  linhas?: number
  esperaMs?: number
}) {
  const [rascunho, setRascunho] = useState<string | null>(null)
  const pendente = useRef<string | null>(null)
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const guardar = useRef(onGuardar)
  useEffect(() => {
    guardar.current = onGuardar
  })

  const gravarPendente = () => {
    clearTimeout(temporizador.current)
    if (pendente.current !== null) {
      guardar.current(pendente.current)
      pendente.current = null
    }
  }

  // ao mudar de dia ou fechar a página, grava o que ficou por gravar
  useEffect(() => gravarPendente, [])

  return (
    <label className="campo-inteiro">
      {rotulo}
      <textarea
        rows={linhas}
        autoComplete="off"
        value={rascunho ?? valor}
        onChange={(e) => {
          const texto = e.target.value
          setRascunho(texto)
          pendente.current = texto
          clearTimeout(temporizador.current)
          temporizador.current = setTimeout(gravarPendente, esperaMs)
        }}
        onBlur={() => {
          gravarPendente()
          setRascunho(null)
        }}
      />
    </label>
  )
}

const CAMPOS_DIARIO = [
  { campo: 'journalEntry', rotulo: 'Como foi o dia', linhas: 5 },
  { campo: 'bestMoment', rotulo: 'Melhor momento', linhas: 2 },
  { campo: 'gratitude', rotulo: 'Gratidão', linhas: 2 },
]

const NIVEIS = [
  { campo: 'energyLevel', rotulo: 'Energia' },
  { campo: 'stressLevel', rotulo: 'Stress' },
  { campo: 'anxietyLevel', rotulo: 'Ansiedade' },
]

function textoDe(dia: DayData, campo: string): string {
  const v = dia[campo]
  return typeof v === 'string' || typeof v === 'number' ? String(v) : ''
}

export function DiarioCard({ dia, onGuardar }: { dia: DayData; onGuardar: (patch: DayData) => void }) {
  return (
    <section className="cartao largo">
      <h3>Diário</h3>
      <div className="form-campos">
        {CAMPOS_DIARIO.map(({ campo, rotulo, linhas }) => (
          <CampoDiario key={campo} rotulo={rotulo} linhas={linhas} valor={textoDe(dia, campo)} onGuardar={(t) => onGuardar({ [campo]: t })} />
        ))}
        <div className="niveis campo-inteiro">
          {NIVEIS.map(({ campo, rotulo }) => (
            <label key={campo}>
              {rotulo} (1 a 10)
              <select name={campo} value={textoDe(dia, campo)} onChange={(e) => onGuardar({ [campo]: e.target.value })}>
                <option value="">Sem registo</option>
                {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          ))}
        </div>
      </div>
    </section>
  )
}
