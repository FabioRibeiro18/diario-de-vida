import { useEffect, useState } from 'react'
import { formatarNumero } from '../dados/pesoSono'

export type LinhaRanking = { pos: number; nome: string; valor: number; eu: boolean }
export type PedirRanking = (metrica: string, periodo: string) => Promise<LinhaRanking[]>

const METRICAS = [
  { id: 'km', nome: 'Distância', unidade: 'km' },
  { id: 'min', nome: 'Tempo', unidade: 'min' },
  { id: 'dias', nome: 'Dias com registo', unidade: 'dias' },
]
const PERIODOS = [
  { id: 'mes', nome: 'Este mês' },
  { id: 'semana', nome: 'Esta semana' },
]

export function RankingPage({ pedir }: { pedir: PedirRanking }) {
  const [metrica, setMetrica] = useState('km')
  const [periodo, setPeriodo] = useState('mes')
  const [estado, setEstado] = useState<{ chave: string; linhas: LinhaRanking[] | null; erro: boolean }>({ chave: '', linhas: null, erro: false })
  const chave = `${metrica}|${periodo}`

  useEffect(() => {
    let ativo = true
    pedir(metrica, periodo).then((linhas) => {
      if (ativo) setEstado({ chave, linhas, erro: false })
    }).catch(() => {
      if (ativo) setEstado({ chave, linhas: null, erro: true })
    })
    return () => {
      ativo = false
    }
  }, [pedir, metrica, periodo, chave])

  const unidade = METRICAS.find((m) => m.id === metrica)?.unidade ?? ''
  const pronto = estado.chave === chave

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Ranking</h2>
        <div className="dia-nav">
          <label className="so-leitor" htmlFor="ranking-metrica">Métrica</label>
          <select id="ranking-metrica" name="metrica" className="seletor" value={metrica} onChange={(e) => setMetrica(e.target.value)}>
            {METRICAS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
          <label className="so-leitor" htmlFor="ranking-periodo">Período</label>
          <select id="ranking-periodo" name="periodo" className="seletor" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
            {PERIODOS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </div>
      </div>
      <section className="cartao">
        {!pronto ? <p role="status" className="vazio">A carregar…</p> : null}
        {pronto && estado.erro ? <p role="alert" className="erro">Não foi possível carregar o ranking. Verifica a internet e tenta de novo.</p> : null}
        {pronto && estado.linhas?.length === 0 ? <p className="vazio">Ainda não há participantes.</p> : null}
        {pronto && estado.linhas?.length ? (
          <table className="tabela-ranking">
            <thead><tr><th scope="col">Posição</th><th scope="col">Nome</th><th scope="col">Total</th></tr></thead>
            <tbody>
              {estado.linhas.map((l, i) => (
                <tr key={`${l.nome}-${i}`} className={l.eu ? 'linha-eu' : undefined}>
                  <td>{l.pos}.º</td>
                  <td>{l.nome}{l.eu ? ' (tu)' : ''}</td>
                  <td>{formatarNumero(l.valor)} {unidade}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>
    </div>
  )
}
