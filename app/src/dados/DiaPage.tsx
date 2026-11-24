import type { PratoDoDia } from '../compras/ementa'
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { PesoCard, SonoCard } from './PesoSonoCards'
import { RefeicoesCard } from './RefeicoesCard'
import { RegistoRapido } from './RegistoRapido'
import { TrabalhoCard } from './TrabalhoCard'
import type { DayStore, SyncStatus } from './dayStore'
import type { Estimativa } from '../ia/ia'
import type { Alimento } from './alimentos'
import { Grafico } from '../estatisticas/Grafico'
import { METRICAS, formatarHorasMin, resumoSerie, serie, tendencia } from '../estatisticas/estatisticas'
import { concluirSessao, descricaoSessao, estadoDaSessao, gravarDia, lerPlano } from '../passadeira/passadeira'
import { eventosDoDia } from './linhaDoTempo'
import { HUMORES, lerHumor, patchHumor } from './humor'
import { formatarNumero, horasDeSono, paraNumero } from './pesoSono'
import { proximoCopo } from './agua'
import type { Favorita } from './refeicoes'
import { dataLocal, formatarData, resumirDia, somarDias } from './resumoDia'
import { REGISTOS_INICIO, bancoDeHoras, calcularDia, formatarHoras, formatarSaldo } from './trabalho'

const ESTADO: Record<SyncStatus, string> = {
  synced: '☁ Tudo guardado',
  syncing: '⟳ A guardar…',
  offline: '📴 Sem ligação. Envio quando a ligação voltar',
  error: '⚠ Erro ao guardar. Nova tentativa em breve',
}

const PAINEIS = [
  { id: 'dia', nome: 'O teu dia' },
  { id: 'refeicao', nome: 'Refeição' },
  { id: 'peso', nome: 'Peso' },
  { id: 'sono', nome: 'Sono' },
  { id: 'trabalho', nome: 'Trabalho' },
] as const

type Painel = (typeof PAINEIS)[number]['id']

// dias anteriores usados nas sugestões de refeições e no gráfico de peso
const DIAS_HISTORICO = Array.from({ length: 30 }, (_, i) => i + 1)

function horaAgora() {
  return new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
}

type Props = {
  store: DayStore
  calcularKcal?: (nome: string) => Promise<Estimativa>
  /** Pratos da ementa da semana para um dia (vêm das Compras). */
  ementaDe?: (data: string) => PratoDoDia[]
  pesquisarAlimento?: (termo: string) => Promise<Alimento[]>
  carregarPlano?: () => Promise<string | null>
  irPara?: { data: string; n: number } | null
  metaKcal?: number | null
  favoritas?: Favorita[]
  onFavoritas?: (f: Favorita[]) => void
  painelHoje?: ReactNode
}

export function DiaPage({ store, calcularKcal, ementaDe, pesquisarAlimento, carregarPlano, irPara, metaKcal, favoritas, onFavoritas, painelHoje }: Props) {
  const [hoje, setHoje] = useState(() => dataLocal(new Date()))
  const [data, setData] = useState(hoje)
  const [painel, setPainel] = useState<Painel>('dia')
  const [plano, setPlano] = useState<string | null>(null)
  useSyncExternalStore(store.subscribe, store.version)

  const [irParaVisto, setIrParaVisto] = useState<typeof irPara>(null)
  if (irPara !== irParaVisto) {
    setIrParaVisto(irPara)
    if (irPara) {
      setData(irPara.data)
      setPainel('refeicao')
    }
  }

  useEffect(() => {
    const carregar = () => store.refresh(REGISTOS_INICIO < somarDias(data, -DIAS_HISTORICO.length) ? REGISTOS_INICIO : somarDias(data, -DIAS_HISTORICO.length), hoje)
    void carregar()
    const voltou = () => {
      // a app pode ficar aberta de um dia para o outro
      const agora = dataLocal(new Date())
      if (agora !== hoje) {
        setHoje(agora)
        if (data === hoje) setData(agora)
      }
      void store.retry()
      void carregar()
    }
    window.addEventListener('online', voltou)
    window.addEventListener('focus', voltou)
    return () => {
      window.removeEventListener('online', voltou)
      window.removeEventListener('focus', voltou)
    }
  }, [store, data, hoje])

  useEffect(() => {
    if (!carregarPlano) return
    let ativo = true
    carregarPlano().then((p) => {
      if (ativo) setPlano(p)
    }).catch(() => {
      // sem plano, a página funciona na mesma
    })
    return () => {
      ativo = false
    }
  }, [carregarPlano])

  // Alt+← e Alt+→ mudam de dia, sem passar o dia de hoje
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      setData((d) => (e.key === 'ArrowLeft' ? somarDias(d, -1) : d < hoje ? somarDias(d, 1) : d))
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [hoje])

  const dados = store.getDay(data)
  const dia = resumirDia(dados)
  const peso = paraNumero(dados.weight)
  const trabalho = calcularDia(dados)
  const sono = horasDeSono(dados.bedtime, dados.waketime)
  const banco = bancoDeHoras(store.daysBetween(REGISTOS_INICIO, hoje))
  const eventos = eventosDoDia(dados)
  // do mais recente para o mais antigo
  const historico = DIAS_HISTORICO.map((n) => {
    const d = somarDias(data, -n)
    return { data: d, dados: store.getDay(d) }
  })
  const pesos = serie([...historico, { data, dados }], data, 30, METRICAS.peso)
  const rPesos = resumoSerie(pesos)
  const variacao = rPesos.dias > 1 && rPesos.primeiro !== null && rPesos.ultimo !== null ? rPesos.ultimo - rPesos.primeiro : null
  const mediaPeso = tendencia(pesos)
  const sonos = serie([...historico, { data, dados }], data, 30, METRICAS.sono)
  const rSonos = resumoSerie(sonos)
  const humor = lerHumor(dados)
  const faltamKcal = metaKcal ? metaKcal - dia.kcal : null
  const sessao = data === hoje && plano ? lerPlano(plano, hoje).find((s) => s.data === hoje) : undefined
  const proxima = sessao && estadoDaSessao(sessao, dados, hoje) === 'hoje' ? sessao : undefined
  const registoProxima = proxima ? concluirSessao(proxima) : null
  const mudarCopos = (delta: number) => store.add(data, 'waterCount', delta)
  const guardar = (patch: Record<string, unknown>) => gravarDia(store, data, patch)

  return (
    <div className="pagina-dia">
      <div className="dia-topo">
        <h2 className="titulo-pagina">{data === hoje ? `Hoje, ${formatarData(data)}` : formatarData(data)}</h2>
        <div className="dia-nav">
          <span role="status" className={`estado estado-${store.status()}`}>{ESTADO[store.status()]}</span>
          {data !== hoje ? <button type="button" className="secundario" onClick={() => setData(hoje)}>Hoje</button> : null}
          <input type="date" className="dia-data" aria-label="Escolher dia" max={hoje} value={data} onChange={(e) => { if (e.target.value && e.target.value <= hoje) setData(e.target.value) }} />
          <button type="button" className="secundario quadrado" aria-label="Dia anterior" onClick={() => setData(somarDias(data, -1))}>‹</button>
          <button type="button" className="secundario quadrado" aria-label="Dia seguinte" disabled={data >= hoje} onClick={() => setData(somarDias(data, 1))}>›</button>
        </div>
      </div>

      <section className="faixa" aria-label="Resumo do dia">
        <button type="button" title="Abrir Refeição" aria-pressed={painel === 'refeicao'} onClick={() => setPainel('refeicao')}>
          <span>{faltamKcal === null ? 'Calorias' : faltamKcal >= 0 ? `Calorias · faltam ${formatarNumero(faltamKcal)}` : `Calorias · mais ${formatarNumero(-faltamKcal)}`}</span>
          <strong>{formatarNumero(dia.kcal)}{metaKcal ? <small> / {formatarNumero(metaKcal)}</small> : null}</strong>
        </button>
        <button type="button" title="Abrir Peso" aria-pressed={painel === 'peso'} onClick={() => setPainel('peso')}><span>Peso</span><strong>{peso === null ? '—' : formatarNumero(peso)} {peso === null ? null : <small>kg</small>}</strong></button>
        <button type="button" title="Abrir Sono" aria-pressed={painel === 'sono'} onClick={() => setPainel('sono')}><span>Sono</span><strong>{sono === null ? '—' : formatarHorasMin(sono)}</strong></button>
        <button type="button" title="Abrir Trabalho" aria-pressed={painel === 'trabalho'} onClick={() => setPainel('trabalho')}><span>Trabalho</span><strong>{trabalho ? formatarHoras(trabalho.trabalhado) : '—'}</strong></button>
        <button type="button" title="Abrir Trabalho" onClick={() => setPainel('trabalho')}><span>Banco de horas</span><strong className="realce">{formatarSaldo(banco.totalMin)}</strong></button>
      </section>

      <RegistoRapido key={`rapido-${data}`} dia={dados} horaAgora={data === hoje ? horaAgora : undefined} onGuardar={guardar} />

      <div className="dia-colunas">
        <main className="dia-principal">
          <section className="cartao">
            <div className="registar" role="group" aria-label="Secção do dia">
              {PAINEIS.map((p) => (
                <button type="button" key={p.id} className="separador" aria-pressed={painel === p.id} onClick={() => setPainel(p.id)}>{p.nome}</button>
              ))}
            </div>
          </section>

          <aside className="dia-info" aria-label="Progresso" hidden={painel !== 'dia'}>
            {data === hoje ? painelHoje : null}
            <section className="cartao">
              <h3>Como te sentes?</h3>
              <div className="humores" role="group" aria-label="Humor do dia">
                {HUMORES.map((h) => (
                  <button type="button" key={h.valor} className="secundario quadrado" aria-label={h.nome} title={h.nome} aria-pressed={humor === h.valor} onClick={() => store.update(data, patchHumor(dados, h.valor, new Date()))}>{h.icone}</button>
                ))}
              </div>
            </section>
            <section className="cartao">
              <h3>Água</h3>
              <p className="valor">{formatarNumero(dia.copos)} <small>de {dia.metaCopos} copos · {formatarNumero(dia.copos * 0.2)} de {formatarNumero(dia.metaCopos * 0.2)} L</small></p>
              <div className="barra" role="progressbar" aria-label="Copos de água" aria-valuemin={0} aria-valuemax={dia.metaCopos} aria-valuenow={Math.min(dia.copos, dia.metaCopos)}>
                <i style={{ width: `${Math.min(100, (dia.copos / dia.metaCopos) * 100)}%` }} />
              </div>
              {data === hoje ? <ProximoCopo copos={dia.copos} meta={dia.metaCopos} /> : null}
              <div className="acoes">
                <button type="button" className="secundario quadrado" aria-label="Menos um copo" disabled={dia.copos === 0} onClick={() => mudarCopos(-Math.min(1, dia.copos))}>−</button>
                <button type="button" className="secundario esticar" aria-label="Mais um copo" onClick={() => mudarCopos(1)}>+ 1 copo</button>
                <button type="button" className="secundario" aria-label="Água do treino, meio litro" title="Soma 2,5 copos (500 ml)" onClick={() => mudarCopos(2.5)}>Treino · 0,5 L</button>
              </div>
            </section>
            <Grafico
              titulo="Peso, 30 dias"
              unidade="kg"
              tipo="linha"
              pontos={pesos}
              resumo={mediaPeso?.diferenca != null
                ? `Média 7 dias: ${formatarNumero(mediaPeso.media)} kg (${mediaPeso.diferenca > 0 ? '+' : ''}${formatarNumero(mediaPeso.diferenca)})`
                : variacao === null ? undefined : `${variacao > 0 ? '+' : ''}${formatarNumero(variacao)} kg`}
            />
          </aside>

          {/* ficam montados: mudar de separador não perde o que estava a ser escrito */}
          <div hidden={painel !== 'refeicao'}>
            <RefeicoesCard
              key={data}
              dia={dados}
              diaAnterior={store.getDay(somarDias(data, -1))}
              historico={historico.map((h) => h.dados).reverse()}
              onGuardar={(meals) => store.update(data, { meals })}
              calcularKcal={calcularKcal}
              pesquisarAlimento={pesquisarAlimento}
              horaAgora={data === hoje ? horaAgora : undefined}
              favoritas={favoritas}
              onFavoritas={onFavoritas}
              ementa={ementaDe?.(data)}
            />
          </div>
          <div hidden={painel !== 'peso'}><PesoCard key={`peso-${data}`} dia={dados} historico={historico} horaAgora={horaAgora} onGuardar={guardar} /></div>
          <div className="dia-info" hidden={painel !== 'sono'}>
            <SonoCard key={`sono-${data}`} dia={dados} onGuardar={guardar} />
            <Grafico
              titulo="Sono, 30 dias"
              unidade="h"
              tipo="barras"
              pontos={sonos}
              resumo={rSonos.media === null ? undefined : `Média: ${formatarHorasMin(rSonos.media)} em ${rSonos.dias} ${rSonos.dias === 1 ? 'noite' : 'noites'}`}
            />
          </div>
          <div hidden={painel !== 'trabalho'}><TrabalhoCard dia={dados} data={data} todosOsDias={store.daysBetween(REGISTOS_INICIO, hoje)} horaAgora={horaAgora} onGuardar={guardar} /></div>

          <section className="cartao" hidden={painel !== 'dia'}>
            <h3 className="so-leitor">O teu dia</h3>
            {eventos.length === 0 && !proxima ? <p className="vazio">Ainda não há registos neste dia.</p> : null}
            <ol className="linha-tempo">
              {eventos.map((e) => (
                <li key={e.id}>
                  <time>{e.hora ?? '—'}</time>
                  <div>
                    <span className="linha-titulo">{e.titulo}</span>
                    {e.detalhe ? <small>{e.detalhe}</small> : null}
                  </div>
                </li>
              ))}
            </ol>
            {proxima ? (
              <div className="a-seguir">
                <div>
                  <strong>A seguir: passadeira</strong>
                  <small>{descricaoSessao(proxima)}</small>
                </div>
                {registoProxima ? <button type="button" className="secundario" onClick={() => gravarDia(store, data, registoProxima)}>Registar sessão</button> : null}
              </div>
            ) : null}
          </section>
        </main>
      </div>
    </div>
  )
}

// Atualiza sozinho de minuto a minuto, para a contagem não ficar parada.
function ProximoCopo({ copos, meta }: { copos: number; meta: number }) {
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  return <p className="detalhe">{proximoCopo(copos, meta, agora)}</p>
}
