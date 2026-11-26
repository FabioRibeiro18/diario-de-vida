import { diaSemTrabalho, type Ausencia } from '../dados/trabalho'
import { diasDoMes } from './avisosEventos'
import type { Evento } from './calendario'

const SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const FORMATO_DIA = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long' })
const MAX_VISIVEIS = 2

type Props = {
  ano: number
  mes: number
  hoje: string
  escolhido: string
  eventos: Evento[]
  onEscolher: (data: string) => void
  onMudarMes: (delta: number) => void
  onHoje: () => void
  // férias e folgas marcadas na página Trabalho, por data
  ausencias?: Map<string, Ausencia>
}

export function MesCalendario({ ano, mes, hoje, escolhido, eventos, onEscolher, onMudarMes, onHoje, ausencias }: Props) {
  const porDia = new Map<string, Evento[]>()
  for (const e of eventos) porDia.set(e.data, [...(porDia.get(e.data) ?? []), e])
  return (
    <div className="mes-calendario">
      <div className="mes-topo">
        <button type="button" className="secundario" aria-label="Mês anterior" onClick={() => onMudarMes(-1)}>‹</button>
        <strong className="mes-nome">{FORMATO_MES.format(new Date(ano, mes, 1))}</strong>
        <button type="button" className="secundario" aria-label="Mês seguinte" onClick={() => onMudarMes(1)}>›</button>
        <button type="button" className="sugestao" onClick={onHoje}>Hoje</button>
      </div>
      <div className="mes-grelha" role="group" aria-label="Dias do mês">
        {SEMANA.map((s) => <span className="mes-semana" key={s} aria-hidden="true">{s}</span>)}
        {diasDoMes(ano, mes).map((d) => {
          const doDia = porDia.get(d.data) ?? []
          const [a, m, dd] = d.data.split('-').map(Number)
          const nome = FORMATO_DIA.format(new Date(a, m - 1, dd))
          // Como na página Trabalho: fim de semana é Descanso; feriado mostra o nome por baixo.
          const livre = diaSemTrabalho(d.data)
          const ausencia = ausencias?.get(d.data)
          const marca = ausencia ? (ausencia === 'ferias' ? 'Férias' : 'Folga') : livre ? (livre === 'Descanso' ? 'Descanso' : 'Feriado') : null
          const feriadoNome = livre && livre !== 'Descanso' ? livre : null
          return (
            <button
              type="button"
              key={d.data}
              className={`mes-dia${d.doMes ? '' : ' fora'}${d.data === hoje ? ' hoje' : ''}`}
              aria-pressed={d.data === escolhido}
              aria-current={d.data === hoje ? 'date' : undefined}
              aria-label={`${nome}${marca ? `, ${marca}` : ''}${feriadoNome ? `, ${feriadoNome}` : ''}${doDia.length ? `, ${doDia.length} ${doDia.length === 1 ? 'evento' : 'eventos'}` : ''}`}
              onClick={() => onEscolher(d.data)}
            >
              <span className="mes-numero">{dd}</span>
              {marca ? <span className={`mes-evento mes-livre${feriadoNome ? ' feriado' : ''}${ausencia ? ` ${ausencia}` : ''}`}>{marca}</span> : null}
              {feriadoNome ? <small>{feriadoNome}</small> : null}
              {doDia.slice(0, MAX_VISIVEIS).map((e) => <span className="mes-evento" key={`${e.tipo}-${e.id ?? e.titulo}-${e.inicio}`}>{e.inicio ? `${e.inicio} ` : ''}{e.titulo}</span>)}
              {doDia.length > MAX_VISIVEIS ? <small>+{doDia.length - MAX_VISIVEIS}</small> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
