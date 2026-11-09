import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { PratoDoDia } from '../compras/ementa'
import type { Estimativa } from '../ia/ia'
import { kcalPara, type Alimento } from './alimentos'
import type { DayData } from './dayStore'
import {
  MOMENTOS,
  adicionar,
  aplicarFavorita,
  guardarFavorita,
  itensDe,
  kcalDe,
  lerRefeicoes,
  nomeDe,
  remover,
  repetir,
  reporItem,
  sugerir,
  type Favorita,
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
  pesquisarAlimento?: (termo: string) => Promise<Alimento[]>
  horaAgora?: () => string
  favoritas?: Favorita[]
  onFavoritas?: (f: Favorita[]) => void
  /** Pratos que a ementa da semana (Compras) tem para este dia. */
  ementa?: PratoDoDia[]
}

type Removido = { momento: Momento; indice: number; item: ItemRefeicao }

function FormRefeicao({ nomeMomento, onAdicionar, calcularKcal, pesquisarAlimento }: {
  pesquisarAlimento?: (termo: string) => Promise<Alimento[]>
  nomeMomento: string
  onAdicionar: (nome: string, kcal: string, aiCalc: boolean) => void
  calcularKcal?: (nome: string) => Promise<Estimativa>
}) {
  const [nome, setNome] = useState('')
  const [kcal, setKcal] = useState('')
  const [aCalcular, setACalcular] = useState(false)
  const [estado, setEstado] = useState('')
  const [calculado, setCalculado] = useState<{ nome: string; kcal: string } | null>(null)
  const [resultados, setResultados] = useState<Alimento[] | null>(null)
  const [escolhido, setEscolhido] = useState<number | null>(null)
  const [gramas, setGramas] = useState('100')
  const campoNome = useRef<HTMLInputElement>(null)

  async function pesquisar() {
    if (!pesquisarAlimento || !nome.trim()) {
      campoNome.current?.focus()
      return
    }
    setACalcular(true)
    setEstado('A pesquisar…')
    setEscolhido(null)
    try {
      const r = await pesquisarAlimento(nome)
      setResultados(r)
      setEstado(r.length ? 'Escolhe um resultado. Os valores são por 100 g.' : 'Não encontrei este alimento. Experimenta outro nome.')
    } catch {
      setResultados(null)
      setEstado('Não foi possível pesquisar. Verifica a internet ou escreve as calorias à mão.')
    } finally {
      setACalcular(false)
    }
  }

  function escolher(a: Alimento) {
    setNome(a.marca ? `${a.nome} (${a.marca})` : a.nome)
    setKcal(String(a.kcal100))
    setEscolhido(a.kcal100)
    setGramas('100')
    setResultados(null)
    setCalculado(null)
    setEstado('Ajusta as gramas e carrega em Adicionar.')
  }

  function mudarGramas(valor: string) {
    setGramas(valor)
    const g = Number(valor.replace(',', '.'))
    if (escolhido !== null && Number.isFinite(g) && g > 0) setKcal(String(kcalPara(escolhido, g)))
  }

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
    setResultados(null)
    setEscolhido(null)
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
      <div className="form-botoes">
        <button type="submit" className="secundario">Adicionar</button>
        {calcularKcal ? (
          <button type="button" className="sugestao" disabled={aCalcular} aria-label={`Calcular calorias com IA em ${nomeMomento}`} onClick={() => void calcular()}>Calcular com IA</button>
        ) : null}
        {pesquisarAlimento ? (
          <button type="button" className="sugestao" disabled={aCalcular} aria-label={`Pesquisar alimento em ${nomeMomento}`} onClick={() => void pesquisar()}>Pesquisar alimento</button>
        ) : null}
      </div>
      {escolhido !== null ? (
        <label className="form-ia">Gramas
          <input name="gramas" inputMode="decimal" autoComplete="off" aria-label={`Gramas em ${nomeMomento}`} value={gramas} onChange={(e) => mudarGramas(e.target.value)} />
        </label>
      ) : null}
      {resultados?.length ? (
        <ul className="resultados-alimentos">
          {resultados.map((a) => (
            <li key={`${a.nome}|${a.marca}`}>
              <button type="button" className="sugestao" onClick={() => escolher(a)}>{a.nome}{a.marca ? ` · ${a.marca}` : ''} · {a.kcal100} kcal/100 g</button>
            </li>
          ))}
        </ul>
      ) : null}
      {calcularKcal || pesquisarAlimento ? <small role="status" className="form-ia">{estado}</small> : null}
    </form>
  )
}

// Um prato da ementa: a IA estima as calorias sozinha e um clique regista-o.
function DaEmenta({ texto, calcularKcal, onRegistar }: { texto: string; calcularKcal?: (nome: string) => Promise<Estimativa>; onRegistar: (kcal: number | null) => void }) {
  const [kcal, setKcal] = useState<number | null>(null)
  const [estado, setEstado] = useState(calcularKcal ? 'a calcular…' : '')

  // A função chega nova a cada render da App; só o texto deve voltar a pedir à IA.
  const calcular = useRef(calcularKcal)
  calcular.current = calcularKcal
  useEffect(() => {
    if (!calcular.current) return
    let ativo = true
    calcular.current(texto)
      .then((r) => { if (ativo) { setKcal(r.kcal); setEstado('') } })
      .catch(() => { if (ativo) setEstado('sem estimativa') })
    return () => { ativo = false }
  }, [texto])

  return (
    <div className="sugestoes ementa-sugestao">
      <span>Na ementa: <strong>{texto}</strong>{kcal !== null ? ` · ~${kcal} kcal` : estado ? ` · ${estado}` : ''}</span>
      <button type="button" className="sugestao" aria-label={`Registar ${texto} da ementa`} onClick={() => onRegistar(kcal)}>+ Registar</button>
    </div>
  )
}

export function RefeicoesCard({ dia, diaAnterior, historico, onGuardar, calcularKcal, pesquisarAlimento, horaAgora, favoritas = [], onFavoritas, ementa = [] }: Props) {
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
          const favoritasDoMomento = favoritas.filter((f) => f.momento === m.id)
          const jaRegistados = new Set(itens.map((i) => nomeDe(i).trim().toLowerCase()))
          const pratos = ementa.filter((p) => p.momento === m.id && !jaRegistados.has(p.texto.trim().toLowerCase()))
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

              {pratos.map((p) => (
                <DaEmenta
                  key={p.texto}
                  texto={p.texto}
                  calcularKcal={calcularKcal}
                  onRegistar={(kcal) => {
                    setRemovido(null)
                    setAviso(`Registado da ementa: ${p.texto}.`)
                    onGuardar(adicionar(refeicoes, m.id, p.texto, kcal ?? 0, kcal !== null, horaAgora?.()))
                  }}
                />
              ))}

              <FormRefeicao
                nomeMomento={m.nome}
                calcularKcal={calcularKcal}
                pesquisarAlimento={pesquisarAlimento}
                onAdicionar={(nome, kcal, aiCalc) => {
                  setRemovido(null)
                  setAviso('')
                  onGuardar(adicionar(refeicoes, m.id, nome, kcal, aiCalc, horaAgora?.()))
                }}
              />

              {onFavoritas && (favoritasDoMomento.length || itens.length) ? (
                <div className="sugestoes">
                  {favoritasDoMomento.map((f) => (
                    <span className="favorita" key={f.id}>
                      <button
                        type="button"
                        className="sugestao"
                        onClick={() => {
                          setRemovido(null)
                          setAviso(`Registada: ${f.nome}.`)
                          onGuardar(aplicarFavorita(refeicoes, f, horaAgora?.()))
                        }}
                      >★ {f.nome} · {f.itens.reduce((s, i) => s + i.kcal, 0)}</button>
                      <button type="button" className="remover" aria-label={`Retirar ${f.nome} das favoritas`} onClick={() => onFavoritas(favoritas.filter((x) => x.id !== f.id))}>×</button>
                    </span>
                  ))}
                  {itens.length ? (
                    <button
                      type="button"
                      className="sugestao"
                      onClick={() => {
                        const novas = guardarFavorita(favoritas, refeicoes, m.id, crypto.randomUUID())
                        setRemovido(null)
                        setAviso(novas === favoritas ? 'Esta refeição já está nas favoritas.' : 'Guardada nas favoritas.')
                        if (novas !== favoritas) onFavoritas(novas)
                      }}
                    >☆ Guardar como favorita</button>
                  ) : null}
                </div>
              ) : null}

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
