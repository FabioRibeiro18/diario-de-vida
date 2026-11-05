import { useEffect, useState, useSyncExternalStore } from 'react'
import type { DayStore, SyncStatus } from './dayStore'
import { dataLocal, formatarData, resumirDia, somarDias } from './resumoDia'

const ESTADO: Record<SyncStatus, string> = {
  synced: '☁ Tudo guardado na nuvem',
  syncing: '⟳ A guardar…',
  offline: '📴 Sem ligação. Envio assim que voltar',
  error: '⚠ Erro ao guardar. Vou tentar de novo',
}

export function DiaPage({ store }: { store: DayStore }) {
  const [hoje, setHoje] = useState(() => dataLocal(new Date()))
  const [data, setData] = useState(hoje)
  useSyncExternalStore(store.subscribe, () => `${store.status()}|${JSON.stringify(store.getDay(data))}`)

  useEffect(() => {
    void store.refresh(data, data)
    const voltou = () => {
      // a app pode ficar aberta de um dia para o outro
      const agora = dataLocal(new Date())
      if (agora !== hoje) {
        setHoje(agora)
        if (data === hoje) setData(agora)
      }
      void store.retry()
      void store.refresh(data, data)
    }
    window.addEventListener('online', voltou)
    window.addEventListener('focus', voltou)
    return () => {
      window.removeEventListener('online', voltou)
      window.removeEventListener('focus', voltou)
    }
  }, [store, data, hoje])

  const dia = resumirDia(store.getDay(data))
  const mudarCopos = (delta: number) => store.update(data, { waterCount: Math.max(0, dia.copos + delta) })

  return (
    <>
      <div className="dia-topo">
        <div className="dia-nav">
          <button type="button" className="secundario" aria-label="Dia anterior" onClick={() => setData(somarDias(data, -1))}>‹</button>
          <h2>{data === hoje ? 'Hoje' : formatarData(data)}</h2>
          <button type="button" className="secundario" aria-label="Dia seguinte" disabled={data >= hoje} onClick={() => setData(somarDias(data, 1))}>›</button>
          {data !== hoje && <button type="button" className="secundario" onClick={() => setData(hoje)}>Hoje</button>}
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

        <section className="cartao">
          <h3>Refeições</h3>
          <p className="valor">{dia.kcal} <small>kcal</small></p>
          {dia.refeicoes.length === 0 ? <p className="vazio">Sem refeições registadas.</p> : (
            <ul>{dia.refeicoes.map((m, i) => <li key={i}><span>{m.nome}</span><small>{m.momento} · {m.kcal} kcal</small></li>)}</ul>
          )}
        </section>

        <section className="cartao">
          <h3>Peso</h3>
          <p className="valor">{dia.peso || '—'} {dia.peso && <small>kg</small>}</p>
        </section>

        <section className="cartao">
          <h3>Sono</h3>
          <p className="valor">{dia.deitar || '—'} <small>até</small> {dia.acordar || '—'}</p>
        </section>

        <section className="cartao">
          <h3>Trabalho</h3>
          <p className="valor">{dia.entrada || '—'} <small>até</small> {dia.saida || '—'}</p>
        </section>

        <section className="cartao">
          <h3>Exercício</h3>
          {dia.exercicios.length === 0 ? <p className="vazio">Sem exercícios registados.</p> : (
            <ul>{dia.exercicios.map((e, i) => <li key={i}><span>{e.nome}</span>{e.minutos && <small>{e.minutos} min</small>}</li>)}</ul>
          )}
        </section>

        {dia.diario && (
          <section className="cartao largo">
            <h3>Diário</h3>
            <p className="diario">{dia.diario}</p>
          </section>
        )}
      </div>
    </>
  )
}
