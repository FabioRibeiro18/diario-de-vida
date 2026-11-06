import { useEffect, useState, useSyncExternalStore } from 'react'
import type { DayStore } from '../dados/dayStore'
import { formatarNumero, type DiaDatado } from '../dados/pesoSono'
import type { PedirIa } from '../ia/ia'
import { BalancoCard } from './BalancoCard'
import { Grafico } from './Grafico'
import { METRICAS, formatarHorasMin, media, relatorioDoMes, resumoSerie, serie, tendencia } from './estatisticas'

const PERIODOS = [
  { dias: 7, nome: '7 dias' },
  { dias: 14, nome: '14 dias' },
  { dias: 30, nome: '30 dias' },
  { dias: 90, nome: '3 meses' },
]

const INICIO = '2000-01-01'
const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })

function nomeDias(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`
}

function Relatorio({ dias, hoje }: { dias: DiaDatado[]; hoje: string }) {
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)))
  const [mes, setMes] = useState(Number(hoje.slice(5, 7)) - 1)
  const r = relatorioDoMes(dias, ano, mes)
  const nome = FORMATO_MES.format(new Date(ano, mes, 1))
  const emCurso = ano === Number(hoje.slice(0, 4)) && mes === Number(hoje.slice(5, 7)) - 1

  function mudar(delta: number) {
    const d = new Date(ano, mes + delta, 1)
    setAno(d.getFullYear())
    setMes(d.getMonth())
  }

  const sono = media(r.sono)
  const agua = media(r.aguas)
  const kcal = media(r.kcals)
  const delta = r.pesos.length > 1 ? r.pesos[r.pesos.length - 1] - r.pesos[0] : null

  return (
    <section className="cartao largo relatorio">
      <div className="dia-topo">
        <h3>Relatório do mês</h3>
        <div className="dia-nav">
          <button type="button" className="secundario" aria-label="Mês anterior" onClick={() => mudar(-1)}>‹</button>
          <strong className="relatorio-mes">{nome}</strong>
          <button type="button" className="secundario" aria-label="Mês seguinte" disabled={emCurso} onClick={() => mudar(1)}>›</button>
        </div>
      </div>
      {r.registos === 0 ? <p className="vazio">Não há registos neste mês.</p> : (
        <dl className="metricas relatorio-grelha">
          <div><dt>Presença</dt><dd>{r.registos} de {r.diasNoMes} dias</dd><small>{emCurso ? 'Mês a decorrer' : 'Com pelo menos um registo'}</small></div>
          <div><dt>Sono</dt><dd>{sono === null ? '—' : `${formatarHorasMin(sono)} por noite`}</dd><small>{nomeDias(r.sono.length, 'noite', 'noites')}</small></div>
          <div><dt>Peso</dt><dd>{delta === null ? '—' : `${delta > 0 ? '+' : ''}${formatarNumero(delta)} kg`}</dd><small>{nomeDias(r.pesos.length, 'pesagem', 'pesagens')}</small></div>
          <div><dt>Água</dt><dd>{agua === null ? '—' : `${formatarNumero(agua)} copos/dia`}</dd><small>{nomeDias(r.diasAgua, 'dia', 'dias')} com registo</small></div>
          <div><dt>Refeições</dt><dd>{kcal === null ? '—' : `${Math.round(kcal)} kcal/dia`}</dd><small>{nomeDias(r.nRefeicoes, 'item', 'itens')} em {nomeDias(r.diasRefeicoes, 'dia', 'dias')}</small></div>
          <div><dt>Treino</dt><dd>{formatarNumero(r.treinoKm)} km</dd><small>{nomeDias(r.diasTreino, 'sessão', 'sessões')} · {formatarNumero(r.treinoMin)} min</small></div>
        </dl>
      )}
    </section>
  )
}

export function EstatisticasPage({ store, hoje, metaKcal, pedirLocal, gastosEntre }: { store: DayStore; hoje: string; metaKcal?: number | null; pedirLocal?: PedirIa; gastosEntre?: (de: string, ate: string) => Promise<number | null> }) {
  useSyncExternalStore(store.subscribe, store.version)
  const [periodo, setPeriodo] = useState(30)

  useEffect(() => {
    void store.refresh(INICIO, hoje)
  }, [store, hoje])

  const dias = store.daysBetween(INICIO, hoje)
  const de = (nome: string) => serie(dias, hoje, periodo, METRICAS[nome])
  const peso = de('peso')
  const rPeso = resumoSerie(peso)
  const variacao = rPeso.dias > 1 && rPeso.primeiro !== null && rPeso.ultimo !== null ? rPeso.ultimo - rPeso.primeiro : null
  const mediaDe = (nome: string, unidade: string) => {
    const m = resumoSerie(de(nome)).media
    return m === null ? undefined : `Média ${formatarNumero(m >= 100 ? Math.round(m) : m)} ${unidade}`
  }
  const totalKm = resumoSerie(de('km')).total
  const tendenciaPeso = tendencia(serie(dias, hoje, 14, METRICAS.peso))
  const valorMedia = (nome: string, casas: number) => {
    const m = resumoSerie(de(nome)).media
    return m === null ? '—' : formatarNumero(Number(m.toFixed(casas)))
  }

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Estatísticas</h2>
        <div className="dia-nav" role="group" aria-label="Período">
          {PERIODOS.map((p) => (
            <button type="button" key={p.dias} className="separador" aria-pressed={p.dias === periodo} onClick={() => setPeriodo(p.dias)}>{p.nome}</button>
          ))}
        </div>
      </div>
      <section className="faixa" aria-label="Resumo do período">
        <div><span>Peso</span><strong>{rPeso.ultimo === null ? '—' : formatarNumero(rPeso.ultimo)} {rPeso.ultimo === null ? null : <small>kg</small>}</strong></div>
        <div><span>Calorias por dia</span><strong>{valorMedia('kcal', 0)} <small>kcal</small></strong></div>
        <div><span>Água por dia</span><strong>{valorMedia('agua', 1)} <small>copos</small></strong></div>
        <div><span>Sono por noite</span><strong>{valorMedia('sono', 1)} <small>h</small></strong></div>
        <div><span>Passadeira</span><strong className="realce">{formatarNumero(totalKm)} <small>km</small></strong></div>
      </section>

      {tendenciaPeso ? (
        <p className="detalhe">
          Média do peso nos últimos 7 dias: <strong>{formatarNumero(tendenciaPeso.media)} kg</strong>
          {tendenciaPeso.diferenca === null ? '.' : ` (${tendenciaPeso.diferenca > 0 ? '+' : ''}${formatarNumero(tendenciaPeso.diferenca)} kg face aos 7 dias anteriores).`}
        </p>
      ) : null}

      <div className="cartoes graficos">
        <BalancoCard dias={dias} hoje={hoje} metaKcal={metaKcal} pedirLocal={pedirLocal} gastosEntre={gastosEntre} />
        <Grafico titulo="Peso" unidade="kg" tipo="linha" pontos={peso} resumo={variacao === null ? undefined : `${variacao > 0 ? '+' : ''}${formatarNumero(variacao)} kg no período`} />
        <Grafico titulo="Calorias" unidade="kcal" tipo="barras" pontos={de('kcal')} resumo={mediaDe('kcal', 'kcal')} />
        <Grafico titulo="Água" unidade="copos" tipo="barras" pontos={de('agua')} resumo={mediaDe('agua', 'copos')} />
        <Grafico titulo="Sono" unidade="horas" tipo="barras" pontos={de('sono')} resumo={mediaDe('sono', 'horas')} />
        <Grafico titulo="Trabalho" unidade="horas" tipo="barras" pontos={de('trabalho')} resumo={mediaDe('trabalho', 'horas')} />
        <Grafico titulo="Passadeira" unidade="km" tipo="barras" pontos={de('km')} resumo={totalKm ? `${formatarNumero(totalKm)} km no total` : undefined} />
        <Relatorio dias={dias} hoje={hoje} />
      </div>
    </div>
  )
}
