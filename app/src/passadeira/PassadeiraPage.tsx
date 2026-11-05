import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import type { DayStore } from '../dados/dayStore'
import { formatarNumero, paraNumero } from '../dados/pesoSono'
import { formatarData, somarDias } from '../dados/resumoDia'
import {
  TREINO_VAZIO,
  bateuRecorde,
  calorias,
  concluirSessao,
  descricaoSessao,
  estadoDaSessao,
  estatisticas,
  lerPlano,
  lerTreino,
  ritmo,
  treinoParaPatch,
  ultimoPeso,
  validarTreino,
  velocidade,
  type EstadoSessao,
  type Treino,
} from './passadeira'

type Props = {
  store: DayStore
  hoje: string
  carregarPlano: () => Promise<string | null>
}

const ROTULO_ESTADO: Record<EstadoSessao, string> = {
  feito: '✓ Feito',
  falhado: 'Por fazer',
  hoje: 'Hoje',
  futuro: 'Previsto',
  descanso: 'Descanso',
}

const INICIO = '2000-01-01'

function FormTreino({ inicial, peso, onGuardar, onApagar }: {
  inicial: Treino
  peso: number
  onGuardar: (t: Treino) => void
  onApagar: () => void
}) {
  const [t, setT] = useState(inicial)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const tem = !!(inicial.tempo || inicial.distancia || inicial.inclinacao)

  const min = paraNumero(t.tempo) ?? 0
  const km = paraNumero(t.distancia) ?? 0
  const vel = velocidade(min, km)
  const kcal = calorias(min, km, paraNumero(t.inclinacao) ?? 0, peso)

  function submeter(e: FormEvent) {
    e.preventDefault()
    const problema = validarTreino(t)
    setErro(problema ?? '')
    if (!problema) onGuardar(t)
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
      <button type="submit" className="campo-inteiro">Guardar treino</button>
      {tem ? (
        <button
          type="button"
          className="secundario campo-inteiro"
          onClick={() => {
            if (confirmar) onApagar()
            setConfirmar(!confirmar)
          }}
        >{confirmar ? 'Confirmar: apagar treino' : 'Apagar treino'}</button>
      ) : null}
    </form>
  )
}

export function PassadeiraPage({ store, hoje, carregarPlano }: Props) {
  useSyncExternalStore(store.subscribe, store.version)
  const [data, setData] = useState(hoje)
  const [aviso, setAviso] = useState('')
  const [plano, setPlano] = useState<string | null>(null)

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
  const anteriores = dias.filter((d) => lerTreino(d.dados).tempo || lerTreino(d.dados).distancia).slice(-10).reverse()

  function guardar(t: Treino) {
    const km = paraNumero(t.distancia) ?? 0
    setAviso(bateuRecorde(dias, data, km) ? `🏆 Novo recorde de distância: ${formatarNumero(km)} km!` : '')
    store.update(data, treinoParaPatch(t))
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

      <div className="dia-colunas">
        <main className="dia-principal">
          <section className="cartao">
            <h3>{data === hoje ? 'Treino de hoje' : formatarData(data)}</h3>
            <FormTreino
              key={`${data}|${atual.tempo}|${atual.distancia}|${atual.inclinacao}`}
              inicial={atual}
              peso={ultimoPeso(dias)}
              onGuardar={guardar}
              onApagar={() => {
                setAviso('')
                store.update(data, TREINO_VAZIO)
              }}
            />
          </section>

          <section className="cartao">
            <h3>Plano</h3>
            {sessoes.length === 0 ? <p className="vazio">Sem plano para estes dias. Os planos são criados na app antiga.</p> : (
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
                        <button type="button" className="secundario" aria-label={`Registar sessão de ${formatarData(s.data)}`} onClick={() => store.update(s.data, patch)}>Registar</button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </main>

        <aside className="dia-lateral" aria-label="Últimos treinos">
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
