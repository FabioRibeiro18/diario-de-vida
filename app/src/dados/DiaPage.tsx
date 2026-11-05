import { useEffect, useState, useSyncExternalStore } from 'react'
import { DiarioCard, ExercicioCard } from './ExercicioDiarioCards'
import { PesoCard, SonoCard } from './PesoSonoCards'
import { RefeicoesCard } from './RefeicoesCard'
import { TrabalhoCard } from './TrabalhoCard'
import type { DayStore, SyncStatus } from './dayStore'
import type { Estimativa } from '../ia/ia'
import { dataLocal, formatarData, resumirDia, somarDias } from './resumoDia'
import { BANCO_INICIO } from './trabalho'

const ESTADO: Record<SyncStatus, string> = {
  synced: '☁ Tudo guardado na nuvem',
  syncing: '⟳ A guardar…',
  offline: '📴 Sem ligação. Envio quando a ligação voltar',
  error: '⚠ Erro ao guardar. Nova tentativa em breve',
}

// dias anteriores usados nas sugestões de refeições
const DIAS_HISTORICO = Array.from({ length: 30 }, (_, i) => i + 1)

function horaAgora() {
  return new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
}

export function DiaPage({ store, calcularKcal }: { store: DayStore; calcularKcal?: (nome: string) => Promise<Estimativa> }) {
  const [hoje, setHoje] = useState(() => dataLocal(new Date()))
  const [data, setData] = useState(hoje)
  useSyncExternalStore(store.subscribe, store.version)

  useEffect(() => {
    const carregar = () => store.refresh(BANCO_INICIO < somarDias(data, -DIAS_HISTORICO.length) ? BANCO_INICIO : somarDias(data, -DIAS_HISTORICO.length), hoje)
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

  const dia = resumirDia(store.getDay(data))
  // do mais recente para o mais antigo
  const historico = DIAS_HISTORICO.map((n) => {
    const d = somarDias(data, -n)
    return { data: d, dados: store.getDay(d) }
  })
  const mudarCopos = (delta: number) => store.update(data, { waterCount: Math.max(0, dia.copos + delta) })

  return (
    <>
      <div className="dia-topo">
        <div className="dia-nav">
          <button type="button" className="secundario" aria-label="Dia anterior" onClick={() => setData(somarDias(data, -1))}>‹</button>
          <h2>{data === hoje ? 'Hoje' : formatarData(data)}</h2>
          <button type="button" className="secundario" aria-label="Dia seguinte" disabled={data >= hoje} onClick={() => setData(somarDias(data, 1))}>›</button>
          {data !== hoje ? <button type="button" className="secundario" onClick={() => setData(hoje)}>Hoje</button> : null}
        </div>
        <span role="status" className={`estado estado-${store.status()}`}>{ESTADO[store.status()]}</span>
      </div>

      <div className="cartoes">
        <section className="cartao">
          <h3>Água</h3>
          <p className="valor">{dia.copos} <small>de {dia.metaCopos} copos</small></p>
          <div className="acoes">
            <button type="button" className="secundario" aria-label="Menos um copo" disabled={dia.copos === 0} onClick={() => mudarCopos(-1)}>−</button>
            <button type="button" aria-label="Mais um copo" onClick={() => mudarCopos(1)}>+ Copo</button>
          </div>
        </section>

        <PesoCard
          key={`peso-${data}`}
          dia={store.getDay(data)}
          historico={historico}
          horaAgora={horaAgora}
          onGuardar={(patch) => store.update(data, patch)}
        />

        <SonoCard key={`sono-${data}`} dia={store.getDay(data)} onGuardar={(patch) => store.update(data, patch)} />

        <ExercicioCard key={`exercicio-${data}`} dia={store.getDay(data)} onGuardar={(patch) => store.update(data, patch)} />

        <TrabalhoCard
          dia={store.getDay(data)}
          todosOsDias={store.daysBetween(BANCO_INICIO, hoje)}
          horaAgora={horaAgora}
          onGuardar={(patch) => store.update(data, patch)}
        />

        <RefeicoesCard
          key={data}
          dia={store.getDay(data)}
          diaAnterior={store.getDay(somarDias(data, -1))}
          historico={historico.map((h) => h.dados).reverse()}
          onGuardar={(meals) => store.update(data, { meals })}
          calcularKcal={calcularKcal}
        />

        <DiarioCard key={`diario-${data}`} dia={store.getDay(data)} onGuardar={(patch) => store.update(data, patch)} />
      </div>
    </>
  )
}
