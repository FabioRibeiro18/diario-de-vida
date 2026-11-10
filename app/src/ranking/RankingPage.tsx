import { useEffect, useState } from 'react'
import { formatarNumero } from '../dados/pesoSono'

import { juntarPessoas, type LinhaRanking, type Pessoa } from './pessoas'

export type { LinhaRanking }
export type PedirRanking = (metrica: string, periodo: string) => Promise<LinhaRanking[]>

const PERIODOS = [
  { id: 'semana', nome: 'Esta semana' },
  { id: 'mes', nome: 'Este mês' },
]

function Medida({ rotulo, valor, unidade, maximo }: { rotulo: string; valor: number; unidade: string; maximo: number }) {
  return (
    <div className="medida">
      <div className="medida-topo"><span>{rotulo}</span><strong>{formatarNumero(valor)} <small>{unidade}</small></strong></div>
      <div className="barra" aria-hidden="true"><i style={{ width: `${maximo > 0 ? Math.min(100, (valor / maximo) * 100) : 0}%` }} /></div>
    </div>
  )
}

export function RankingPage({ pedir }: { pedir: PedirRanking }) {
  const [periodo, setPeriodo] = useState('semana')
  const [estado, setEstado] = useState<{ periodo: string; pessoas: Pessoa[] | null; erro: boolean }>({ periodo: '', pessoas: null, erro: false })
  const [recarga, setRecarga] = useState(0)

  // Volta a pedir os números quando a janela regressa ao primeiro plano e a cada minuto.
  useEffect(() => {
    const recarregar = () => {
      if (document.visibilityState === 'visible') setRecarga((n) => n + 1)
    }
    window.addEventListener('focus', recarregar)
    document.addEventListener('visibilitychange', recarregar)
    const relogio = window.setInterval(recarregar, 60_000)
    return () => {
      window.removeEventListener('focus', recarregar)
      document.removeEventListener('visibilitychange', recarregar)
      window.clearInterval(relogio)
    }
  }, [])

  useEffect(() => {
    let ativo = true
    Promise.all([pedir('km', periodo), pedir('min', periodo), pedir('dias', periodo)]).then(([km, min, dias]) => {
      if (ativo) setEstado({ periodo, pessoas: juntarPessoas(km, min, dias), erro: false })
    }).catch(() => {
      if (ativo) setEstado({ periodo, pessoas: null, erro: true })
    })
    return () => {
      ativo = false
    }
  }, [pedir, periodo, recarga])

  const pronto = estado.periodo === periodo
  const pessoas = estado.pessoas ?? []
  const maxKm = Math.max(0, ...pessoas.map((p) => p.km))
  const maxMin = Math.max(0, ...pessoas.map((p) => p.min))
  const maxDias = Math.max(0, ...pessoas.map((p) => p.dias))

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Treino de cada um</h2>
        <div className="dia-nav" role="group" aria-label="Período">
          {PERIODOS.map((p) => (
            <button type="button" key={p.id} className="separador" aria-pressed={periodo === p.id} onClick={() => setPeriodo(p.id)}>{p.nome}</button>
          ))}
        </div>
      </div>
      {!pronto ? <p role="status" className="vazio">A carregar…</p> : null}
      {pronto && estado.erro ? <p role="alert" className="erro">Não foi possível carregar os treinos. Verifica a internet e tenta de novo.</p> : null}
      {pronto && estado.pessoas?.length === 0 ? <p className="vazio">Ainda não há participantes.</p> : null}
      <div className="fichas-treino">
        {pronto ? pessoas.map((p) => {
          const kmh = p.min > 0 ? p.km / (p.min / 60) : 0
          return (
            <section className="cartao" key={p.nome}>
              <h3>{p.nome}{p.eu ? ' (tu)' : ''}</h3>
              <Medida rotulo="Distância" valor={p.km} unidade="km" maximo={maxKm} />
              <Medida rotulo="Tempo" valor={p.min} unidade="min" maximo={maxMin} />
              <Medida rotulo="Dias com registo" valor={p.dias} unidade={p.dias === 1 ? 'dia' : 'dias'} maximo={maxDias} />
              <p className="detalhe">{kmh ? `Velocidade média: ${formatarNumero(kmh)} km/h` : 'Sem treinos neste período.'}</p>
            </section>
          )
        }) : null}
      </div>
    </div>
  )
}
