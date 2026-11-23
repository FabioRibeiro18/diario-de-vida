import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import type { DayStore } from '../dados/dayStore'
import type { PedirIa } from '../ia/ia'
import { pedirConselho } from './treinador'
import { formatarNumero, paraNumero } from '../dados/pesoSono'
import { formatarData, somarDias } from '../dados/resumoDia'
import {
  TREINO_VAZIO,
  analisarHistorico,
  bateuRecorde,
  calorias,
  concluirSessao,
  descricaoSessao,
  estadoDaSessao,
  estatisticas,
  gerarPlano,
  guardarDiasPausa,
  lerDiasPausa,
  lerPlano,
  lerTreino,
  ritmo,
  treinoParaPatch,
  gravarDia,
  ultimoPeso,
  validarTreino,
  velocidade,
  type EstadoSessao,
  type Treino,
} from './passadeira'

type Props = {
  uid?: string
  store: DayStore
  hoje: string
  carregarPlano: () => Promise<string | null>
  guardarPlano: (texto: string) => Promise<void>
  pedir?: PedirIa
}

const ROTULO_ESTADO: Record<EstadoSessao, string> = {
  feito: '✓ Feito',
  falhado: 'Por fazer',
  hoje: 'Hoje',
  futuro: 'Previsto',
  descanso: 'Descanso',
}

const INICIO = '2000-01-01'

// O que foi escrito e ainda não foi guardado sobrevive a mudar de dia ou de secção.
function chaveRascunho(data: string) {
  return `dv2:rascunho-treino:${data}`
}

function lerRascunho(data: string): Treino | null {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(chaveRascunho(data)) ?? 'null') as Partial<Treino> | null
    return v ? { tempo: String(v.tempo ?? ''), distancia: String(v.distancia ?? ''), inclinacao: String(v.inclinacao ?? '') } : null
  } catch {
    return null
  }
}

function gravarRascunho(data: string, t: Treino | null) {
  try {
    if (t) window.sessionStorage.setItem(chaveRascunho(data), JSON.stringify(t))
    else window.sessionStorage.removeItem(chaveRascunho(data))
  } catch {
    // sem rascunho, o formulário continua a funcionar
  }
}

function FormTreino({ data, inicial, peso, onGuardar, onApagar, onMover }: {
  data: string
  inicial: Treino
  peso: number
  onGuardar: (t: Treino) => void
  onApagar: () => void
  onMover: () => void
}) {
  const [t, setTreino] = useState(() => lerRascunho(data) ?? inicial)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const tem = !!(inicial.tempo || inicial.distancia || inicial.inclinacao)
  const porGuardar = t.tempo !== inicial.tempo || t.distancia !== inicial.distancia || t.inclinacao !== inicial.inclinacao

  function setT(novo: Treino) {
    setTreino(novo)
    gravarRascunho(data, novo)
  }

  const min = paraNumero(t.tempo) ?? 0
  const km = paraNumero(t.distancia) ?? 0
  const vel = velocidade(min, km)
  const kcal = calorias(min, km, paraNumero(t.inclinacao) ?? 0, peso)

  function submeter(e: FormEvent) {
    e.preventDefault()
    const problema = validarTreino(t)
    setErro(problema ?? '')
    if (problema) return
    gravarRascunho(data, null)
    onGuardar(t)
  }

  return (
    <form className="form-campos" onSubmit={submeter}>
      <div className="niveis campo-inteiro">
        <label>Tempo (min)<input name="tempo" inputMode="decimal" autoComplete="off" value={t.tempo} onChange={(e) => setT({ ...t, tempo: e.target.value })} /></label>
        <label>Distância (km)<input name="distancia" inputMode="decimal" autoComplete="off" value={t.distancia} onChange={(e) => setT({ ...t, distancia: e.target.value })} /></label>
        <label>Inclinação (%)<input name="inclinacao" inputMode="decimal" autoComplete="off" value={t.inclinacao} onChange={(e) => setT({ ...t, inclinacao: e.target.value })} /></label>
      </div>
      <dl className="metricas campo-inteiro">
        <div><dt>Velocidade</dt><dd>{vel ? `${formatarNumero(vel)} km/h` : '—'}</dd></div>
        <div><dt>Ritmo</dt><dd>{ritmo(vel) ?? '—'} {vel ? 'min/km' : ''}</dd></div>
        <div><dt>Calorias</dt><dd>{kcal ? `${Math.round(kcal)} kcal` : '—'}</dd></div>
      </dl>
      {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
      {porGuardar ? (
        <p className="detalhe campo-inteiro aviso-rascunho">
          Por guardar.{' '}
          <button
            type="button"
            className="ligacao"
            onClick={() => {
              gravarRascunho(data, null)
              setTreino(inicial)
              setErro('')
            }}
          >Descartar</button>
        </p>
      ) : null}
      <button type="submit" className="campo-inteiro">Guardar treino</button>
      {tem && !porGuardar ? <button type="button" className="secundario campo-inteiro" onClick={onMover}>Mover para o dia anterior</button> : null}
      {tem ? (
        <button
          type="button"
          className="secundario campo-inteiro"
          onClick={() => {
            if (confirmar) {
              gravarRascunho(data, null)
              onApagar()
            }
            setConfirmar(!confirmar)
          }}
        >{confirmar ? 'Confirmar: apagar treino' : 'Apagar treino'}</button>
      ) : null}
    </form>
  )
}

// Pela ordem da semana portuguesa; o número é o de Date.getDay()
const DIAS_SEMANA = [{ n: 1, nome: 'Seg' }, { n: 2, nome: 'Ter' }, { n: 3, nome: 'Qua' }, { n: 4, nome: 'Qui' }, { n: 5, nome: 'Sex' }, { n: 6, nome: 'Sáb' }, { n: 0, nome: 'Dom' }]

export function PassadeiraPage({ store, hoje, carregarPlano, guardarPlano, pedir, uid = 'local' }: Props) {
  const [diasPausa, setDiasPausa] = useState(() => lerDiasPausa(window.localStorage, uid))
  useSyncExternalStore(store.subscribe, store.version)
  const [data, setData] = useState(hoje)
  // A app pode ficar aberta junto ao relógio de um dia para o outro: quem estava em «hoje» acompanha a data.
  const [hojeAnterior, setHojeAnterior] = useState(hoje)
  if (hoje !== hojeAnterior) {
    setHojeAnterior(hoje)
    if (data === hojeAnterior) setData(hoje)
  }
  const [aviso, setAviso] = useState('')
  const [plano, setPlano] = useState<string | null>(null)
  const [proposta, setProposta] = useState<string | null>(null)
  const [erroPlano, setErroPlano] = useState('')
  const [aGuardarPlano, setAGuardarPlano] = useState(false)
  const [conselho, setConselho] = useState('')
  const [aPensar, setAPensar] = useState(false)

  useEffect(() => {
    void store.refresh(INICIO, hoje)
    let ativo = true
    void carregarPlano().then((p) => {
      if (ativo) setPlano(p)
    }).catch(() => {
      if (ativo) setPlano(null)
    })
    return () => {
      ativo = false
    }
  }, [store, hoje, carregarPlano])

  const dias = store.daysBetween(INICIO, hoje)
  const stats = estatisticas(dias, hoje)
  const atual = lerTreino(store.getDay(data))
  const sessoes = plano ? lerPlano(plano, hoje) : []
  const historico = analisarHistorico(dias, hoje)
  const sessaoHoje = sessoes.find((s) => s.data === hoje)
  const estadoHoje = sessaoHoje ? estadoDaSessao(sessaoHoje, store.getDay(hoje), hoje) : null
  const patchHoje = sessaoHoje && estadoHoje === 'hoje' ? concluirSessao(sessaoHoje) : null
  const sessoesProposta = proposta ? lerPlano(proposta, hoje) : []
  const anteriores = dias.filter((d) => lerTreino(d.dados).tempo || lerTreino(d.dados).distancia).slice(-10).reverse()

  function guardar(t: Treino) {
    const km = paraNumero(t.distancia) ?? 0
    setAviso(bateuRecorde(dias, data, km) ? `🏆 Novo recorde de distância: ${formatarNumero(km)} km!` : '')
    gravarDia(store, data, treinoParaPatch(t))
  }

  function mover() {
    const anterior = somarDias(data, -1)
    const destino = lerTreino(store.getDay(anterior))
    if (destino.tempo || destino.distancia || destino.inclinacao) {
      setAviso(`${formatarData(anterior)} já tem um treino. Apaga-o primeiro se quiseres substituí-lo.`)
      return
    }
    gravarDia(store, anterior, treinoParaPatch(atual))
    gravarDia(store, data, TREINO_VAZIO)
    setAviso(`Treino movido para ${formatarData(anterior)}.`)
    setData(anterior)
  }

  async function aconselhar() {
    if (!pedir || !historico) return
    setAPensar(true)
    setConselho('')
    try {
      setConselho(await pedirConselho(historico, sessaoHoje, pedir))
    } catch (e) {
      setConselho(e instanceof Error ? e.message : 'O treinador não respondeu. Tenta de novo.')
    } finally {
      setAPensar(false)
    }
  }

  async function usarProposta() {
    if (!proposta) return
    setAGuardarPlano(true)
    setErroPlano('')
    try {
      await guardarPlano(proposta)
      setPlano(proposta)
      setProposta(null)
    } catch {
      setErroPlano('Não foi possível guardar o plano. Verifica a internet e tenta de novo. O plano anterior não foi alterado.')
    } finally {
      setAGuardarPlano(false)
    }
  }

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Passadeira</h2>
        <div className="dia-nav">
          {[0, 1, 2].map((n) => {
            const d = somarDias(hoje, -n)
            return <button type="button" key={n} className="separador" aria-current={d === data ? 'date' : undefined} onClick={() => setData(d)}>{['Hoje', 'Ontem', 'Anteontem'][n]}</button>
          })}
          <label className="so-leitor" htmlFor="dia-treino">Dia do treino</label>
          <input id="dia-treino" name="dia" type="date" max={hoje} value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
        </div>
      </div>

      <p aria-live="polite" className="detalhe">{aviso}</p>

      <section className="faixa" aria-label="Progresso">
        <div><span>Sessões</span><strong>{stats.sessoes}</strong></div>
        <div><span>Distância total</span><strong>{formatarNumero(stats.km)} <small>km</small></strong></div>
        <div><span>Tempo total</span><strong>{formatarNumero(stats.minutos)} <small>min</small></strong></div>
        <div><span>Dias seguidos</span><strong>{stats.sequencia}</strong></div>
        <div><span>Maior distância</span><strong>{formatarNumero(stats.maiorDistancia)} <small>km</small></strong></div>
        <div><span>Melhor velocidade</span><strong className="realce">{formatarNumero(stats.melhorVelocidade)} <small>km/h</small></strong></div>
      </section>

      <section className="plano-hoje" aria-label="Plano de hoje">
        <div>
          <span>Plano de hoje</span>
          <strong>{sessaoHoje ? (sessaoHoje.descanso ? 'Descanso' : descricaoSessao(sessaoHoje)) : 'Sem plano para hoje'}</strong>
        </div>
        {estadoHoje === 'feito' ? <small className="estado-sessao estado-feito">{ROTULO_ESTADO.feito}</small> : null}
        {patchHoje ? <button type="button" className="secundario" onClick={() => gravarDia(store, hoje, patchHoje)}>Registar como feito</button> : null}
      </section>

      <div className="dia-colunas">
        <main className="dia-principal">
          <section className="cartao">
            <h3>{data === hoje ? 'Treino de hoje' : formatarData(data)}</h3>
            <FormTreino
              key={`${data}|${atual.tempo}|${atual.distancia}|${atual.inclinacao}`}
              data={data}
              inicial={atual}
              peso={ultimoPeso(dias)}
              onGuardar={guardar}
              onApagar={() => {
                setAviso('')
                gravarDia(store, data, TREINO_VAZIO)
              }}
              onMover={mover}
            />
          </section>

          <section className="cartao">
            <div className="momento-topo">
              <h3>Plano</h3>
              {historico && !proposta ? (
                <button type="button" className="secundario" onClick={() => { setErroPlano(''); setProposta(gerarPlano(historico, dias, hoje, diasPausa)) }}>Gerar plano com o histórico</button>
              ) : null}
            </div>
            {historico ? (
              <p className="detalhe">
                {historico.sessoes} {historico.sessoes === 1 ? 'sessão' : 'sessões'} no total, a {formatarNumero(historico.velocidadeMedia)} km/h de média.
                {' '}Últimas sessões: {formatarNumero(Math.round(historico.minutosRecentes))} min, {formatarNumero(historico.kmRecentes)} km, {formatarNumero(historico.velocidadeRecente)} km/h.
              </p>
            ) : <p className="detalhe">Regista um treino com tempo e distância para poder gerar um plano.</p>}
            {historico ? (
              <>
                <div className="navegacao" role="group" aria-label="Dias de pausa">
                  <span className="rotulo-pausa">Dias de pausa</span>
                  {DIAS_SEMANA.map((d) => (
                    <button
                      type="button"
                      key={d.n}
                      className="separador"
                      aria-pressed={diasPausa.includes(d.n)}
                      disabled={!diasPausa.includes(d.n) && diasPausa.length >= 6}
                      onClick={() => {
                        const novos = diasPausa.includes(d.n) ? diasPausa.filter((x) => x !== d.n) : [...diasPausa, d.n]
                        setDiasPausa(novos)
                        guardarDiasPausa(window.localStorage, uid, novos)
                        // uma proposta aberta acompanha a escolha
                        if (proposta) setProposta(gerarPlano(historico, dias, hoje, novos))
                      }}
                    >{d.nome}</button>
                  ))}
                </div>
                <p className="detalhe">{diasPausa.length ? `Treinos nos outros ${7 - diasPausa.length} ${7 - diasPausa.length === 1 ? 'dia' : 'dias'}.` : 'Sem dias escolhidos, o plano segue o ritmo do teu histórico.'} Vale para o próximo plano que gerares; o plano guardado só muda quando aceitares o novo.</p>
              </>
            ) : null}
            {proposta ? (
              <div className="proposta-plano">
                <h4>Proposta para os próximos 7 dias</h4>
                <ul className="lista-linhas">
                  {sessoesProposta.map((s) => (
                    <li className="sessao" key={s.data}>
                      <div className="item-nome"><span>{formatarData(s.data)}</span><small>{descricaoSessao(s)}</small></div>
                    </li>
                  ))}
                </ul>
                {erroPlano ? <p role="alert" className="erro">{erroPlano}</p> : null}
                <div className="acoes">
                  <button type="button" disabled={aGuardarPlano} onClick={() => void usarProposta()}>{plano ? 'Substituir o plano atual' : 'Usar este plano'}</button>
                  <button type="button" className="secundario" onClick={() => setProposta(null)}>Cancelar</button>
                </div>
              </div>
            ) : null}
            {sessoes.length === 0 ? <p className="vazio">Sem plano para estes dias.</p> : (
              <ul className="lista-linhas">
                {sessoes.map((s) => {
                  const estado = estadoDaSessao(s, store.getDay(s.data), hoje)
                  const patch = concluirSessao(s)
                  const podeConcluir = !!patch && (estado === 'hoje' || estado === 'falhado')
                  return (
                    <li className="sessao" key={s.data}>
                      <div className="item-nome">
                        <span>{formatarData(s.data)}</span>
                        <small>{descricaoSessao(s)}</small>
                      </div>
                      <small className={`estado-sessao estado-${estado}`}>{ROTULO_ESTADO[estado]}</small>
                      {podeConcluir && patch ? (
                        <button type="button" className="secundario" aria-label={`Registar sessão de ${formatarData(s.data)}`} onClick={() => gravarDia(store, s.data, patch)}>Registar</button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </main>

        <aside className="dia-lateral" aria-label="Últimos treinos">
          {pedir && historico ? (
            <section className="cartao treinador">
              <h3>Treinador</h3>
              <button type="button" className="secundario" disabled={aPensar} onClick={() => void aconselhar()}>{aPensar ? 'A pensar…' : 'Pedir conselho'}</button>
              <p role="status" className="detalhe conselho">{conselho}</p>
              <small className="detalhe">Conselho geral com base nos teus números. Não substitui um profissional de saúde.</small>
            </section>
          ) : null}
          <section className="cartao">
            <h3>Últimos treinos</h3>
            {anteriores.length === 0 ? <p className="vazio">Sem treinos registados.</p> : (
              <ul className="lista-linhas">
                {anteriores.map((d) => {
                  const t = lerTreino(d.dados)
                  return (
                    <li className="treino" key={d.data}>
                      <button type="button" className="ligacao" onClick={() => setData(d.data)}>{formatarData(d.data)}</button>
                      <small>{[t.tempo && `${t.tempo} min`, t.distancia && `${t.distancia} km`, t.inclinacao && `${t.inclinacao}%`].filter(Boolean).join(' · ')}</small>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
