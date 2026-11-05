import { useRef, useState, type FormEvent } from 'react'
import type { Estimativa } from '../ia/ia'
import type { DayData } from './dayStore'
import {
  MOMENTOS,
  adicionar,
  itensDe,
  kcalDe,
  lerRefeicoes,
  nomeDe,
  remover,
  repetir,
  reporItem,
  sugerir,
  type ItemRefeicao,
  type Momento,
  type Refeicoes,
} from './refeicoes'

type Props = {
  dia: DayData
  diaAnterior: DayData
  historico: DayData[]
  onGuardar: (refeicoes: Refeicoes) => void
  calcularKcal?: (nome: string) => Promise<Estimativa>
  horaAgora?: () => string
}

type Removido = { momento: Momento; indice: number; item: ItemRefeicao }

function FormRefeicao({ nomeMomento, onAdicionar, calcularKcal }: {
  nomeMomento: string
  onAdicionar: (nome: string, kcal: string, aiCalc: boolean) => void
  calcularKcal?: (nome: string) => Promise<Estimativa>
}) {
  const [nome, setNome] = useState('')
  const [kcal, setKcal] = useState('')
  const [aCalcular, setACalcular] = useState(false)
  const [estado, setEstado] = useState('')
  const [calculado, setCalculado] = useState<{ nome: string; kcal: string } | null>(null)
  const campoNome = useRef<HTMLInputElement>(null)

  async function calcular() {
    if (!calcularKcal || !nome.trim()) {
      campoNome.current?.focus()
      return
    }
    setACalcular(true)
    setEstado('A calcular…')
    try {
      const r = await calcularKcal(nome)
      setKcal(String(r.kcal))
      setCalculado({ nome, kcal: String(r.kcal) })
      setEstado(`Estimativa: P ${r.proteina} g · HC ${r.carbo} g · G ${r.gordura} g. Confirma e carrega em Adicionar.`)
    } catch (e) {
      setEstado(e instanceof Error ? e.message : 'Não foi possível calcular. Escreve as calorias à mão.')
    } finally {
      setACalcular(false)
    }
  }

  function submeter(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) {
      campoNome.current?.focus()
      return
    }
    onAdicionar(nome, kcal, calculado?.nome === nome && calculado.kcal === kcal)
    setNome('')
    setKcal('')
    setEstado('')
    setCalculado(null)
    campoNome.current?.focus()
  }

  return (
    <form className="form-refeicao" onSubmit={submeter}>
      <input
        ref={campoNome}
        name="nome"
        autoComplete="off"
        placeholder="O que comeste…"
        aria-label={`Alimento em ${nomeMomento}`}
        value={nome}
        onChange={(e) => setNome(e.target.value)}
      />
      <input
        name="kcal"
        type="number"
        inputMode="numeric"
        min="0"
        autoComplete="off"
        placeholder="kcal"
        aria-label={`Calorias em ${nomeMomento}`}
        value={kcal}
        onChange={(e) => setKcal(e.target.value)}
      />
      <button type="submit" className="secundario">Adicionar</button>
      {calcularKcal ? (
        <div className="form-ia">
          <button type="button" className="sugestao" disabled={aCalcular} aria-label={`Calcular calorias com IA em ${nomeMomento}`} onClick={() => void calcular()}>Calcular com IA</button>
          <small role="status">{estado}</small>
        </div>
      ) : null}
    </form>
  )
}

export function RefeicoesCard({ dia, diaAnterior, historico, onGuardar, calcularKcal, horaAgora }: Props) {
  const refeicoes = lerRefeicoes(dia)
  const anterior = lerRefeicoes(diaAnterior)
  const [removido, setRemovido] = useState<Removido | null>(null)
  const [aviso, setAviso] = useState('')

  const total = MOMENTOS.reduce((s, m) => s + itensDe(refeicoes, m.id).reduce((t, i) => t + kcalDe(i), 0), 0)

  function apagar(momento: Momento, indice: number, item: ItemRefeicao) {
    onGuardar(remover(refeicoes, momento, indice))
    setRemovido({ momento, indice, item })
    setAviso('')
  }

  function anular() {
    if (!removido) return
    onGuardar(reporItem(refeicoes, removido.momento, removido.indice, removido.item))
    setRemovido(null)
  }

  function repetirAnterior(momento: Momento) {
    const r = repetir(refeicoes, anterior, momento)
    setRemovido(null)
    if (!r.adicionadas) {
      setAviso('Já estava tudo igual ao dia anterior.')
      return
    }
    onGuardar(r.refeicoes)
    setAviso(r.adicionadas === 1 ? '1 refeição repetida.' : `${r.adicionadas} refeições repetidas.`)
  }

  return (
    <section className="cartao largo">
      <div className="refeicoes-topo">
        <h3>Refeições</h3>
        <p className="valor">{total} <small>kcal</small></p>
      </div>

      <div aria-live="polite" className="refeicoes-aviso">
        {removido ? (
          <>
            <span>Removido: {nomeDe(removido.item)}</span>
            <button type="button" className="secundario" onClick={anular}>Anular</button>
          </>
        ) : aviso ? <span>{aviso}</span> : null}
      </div>

      <div className="momentos">
        {MOMENTOS.map((m) => {
          const itens = itensDe(refeicoes, m.id)
          const subtotal = itens.reduce((s, i) => s + kcalDe(i), 0)
          const temAnterior = itensDe(anterior, m.id).length > 0
          const sugestoes = sugerir(historico, refeicoes, m.id)
          return (
            <div className="momento" key={m.id}>
              <div className="momento-topo">
                <h4>{m.nome}</h4>
                <small>{subtotal} kcal</small>
              </div>

              {itens.length ? (
                <ul className="itens">
                  {itens.map((item, i) => (
                    <li key={`${nomeDe(item)}-${i}`}>
                      <span className="item-nome">{nomeDe(item)}</span>
                      <small>{kcalDe(item)} kcal</small>
                      <button type="button" className="remover" aria-label={`Remover ${nomeDe(item)}`} onClick={() => apagar(m.id, i, item)}>×</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="vazio">Nada registado.</p>}

              <FormRefeicao
                nomeMomento={m.nome}
                calcularKcal={calcularKcal}
                onAdicionar={(nome, kcal, aiCalc) => {
                  setRemovido(null)
                  setAviso('')
                  onGuardar(adicionar(refeicoes, m.id, nome, kcal, aiCalc, horaAgora?.()))
                }}
              />

              {temAnterior || sugestoes.length ? (
                <div className="sugestoes">
                  {temAnterior ? (
                    <button type="button" className="sugestao" onClick={() => repetirAnterior(m.id)}>↺ Repetir dia anterior</button>
                  ) : null}
                  {sugestoes.map((s) => (
                    <button
                      type="button"
                      className="sugestao"
                      key={s.nome}
                      onClick={() => {
                        setRemovido(null)
                        setAviso('')
                        onGuardar(adicionar(refeicoes, m.id, s.nome, s.kcal, false, horaAgora?.()))
                      }}
                    >
                      {s.nome}{s.kcal ? ` · ${s.kcal}` : ''}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}
