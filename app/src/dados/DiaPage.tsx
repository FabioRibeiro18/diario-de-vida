import { useEffect, useState, useSyncExternalStore } from 'react'
import { PesoCard, SonoCard } from './PesoSonoCards'
import { RefeicoesCard } from './RefeicoesCard'
import type { DayStore, SyncStatus } from './dayStore'
import { dataLocal, formatarData, resumirDia, somarDias } from './resumoDia'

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

export function DiaPage({ store }: { store: DayStore }) {
  const [hoje, setHoje] = useState(() => dataLocal(new Date()))
  const [data, setData] = useState(hoje)
  useSyncExternalStore(store.subscribe, store.version)

  useEffect(() => {
    const carregar = () => store.refresh(somarDias(data, -DIAS_HISTORICO.length), data)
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

        <section className="cartao">
          <h3>Trabalho</h3>
          <p className="valor">{dia.entrada || '—'} <small>até</small> {dia.saida || '—'}</p>
        </section>

        <section className="cartao">
          <h3>Exercício</h3>
          {dia.exercicios.length === 0 ? <p className="vazio">Sem exercícios registados.</p> : (
            <ul>{dia.exercicios.map((e, i) => <li key={i}><span>{e.nome}</span>{e.minutos ? <small>{e.minutos} min</small> : null}</li>)}</ul>
          )}
        </section>

        <RefeicoesCard
          key={data}
          dia={store.getDay(data)}
          diaAnterior={store.getDay(somarDias(data, -1))}
          historico={historico.map((h) => h.dados).reverse()}
          onGuardar={(meals) => store.update(data, { meals })}
        />

        {dia.diario ? (
          <section className="cartao largo">
            <h3>Diário</h3>
            <p className="diario">{dia.diario}</p>
          </section>
        ) : null}
      </div>
    </>
  )
}
