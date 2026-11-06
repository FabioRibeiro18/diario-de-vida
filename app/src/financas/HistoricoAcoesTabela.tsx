import type { HistoricoAcoes, MediaCarteira } from './historicoAcoes'

const PCT = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 })
const pct = (n: number | null) => (n === null ? '—' : `${n >= 0 ? '+' : '−'}${PCT.format(Math.abs(n))}%`)

type Props = {
  tickers: string[]
  historico?: HistoricoAcoes
  media: MediaCarteira | null
  estado: string
  aLer: boolean
  onLer: () => void
  onUsarMedia: (pct: number) => void
}

export function HistoricoAcoesTabela({ tickers, historico, media, estado, aLer, onLer, onUsarMedia }: Props) {
  return (
    <>
      <div className="acoes-linha">
        <button type="button" className="secundario" disabled={aLer} onClick={onLer}>{aLer ? 'A ler…' : 'Atualizar histórico'}</button>
        {media ? <button type="button" className="secundario" onClick={() => onUsarMedia(media.pct)}>Usar a média no cenário médio</button> : null}
      </div>
      {estado ? <p className="detalhe" role="status">{estado}</p> : null}
      {historico ? (
        <div className="tabela-rolar">
          <table className="tabela-orcamento">
            <thead><tr><th scope="col">Ação</th><th scope="col">Desde</th><th scope="col">Desde o início</th><th scope="col">10 anos</th><th scope="col">5 anos</th><th scope="col">1 ano</th><th scope="col">Conta na média</th></tr></thead>
            <tbody>
              {tickers.map((t) => {
                const r = historico.porTicker[t]
                if (!r) return <tr key={t}><th scope="row">{t}</th><td colSpan={6}>Sem dados</td></tr>
                return (
                  <tr key={t}>
                    <th scope="row">{t}</th>
                    <td>{r.desde.slice(0, 4)}</td>
                    <td>{pct(r.inicio)}</td>
                    <td>{pct(r.a10)}</td>
                    <td>{pct(r.a5)}</td>
                    <td>{pct(r.a1)}</td>
                    <td>{r.cenario !== null ? `${pct(r.cenario)} (${PCT.format(r.anosCenario)} anos)` : r.suspeito ? 'Não: dados duvidosos' : 'Não: pouco histórico'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      {media ? (
        <p role="status"><strong>Média pesada da carteira: {pct(media.pct)} ao ano</strong>, com {PCT.format(media.cobertura)}% do valor da carteira{media.excluidas.length ? `; ficam de fora ${media.excluidas.join(', ')}` : ''}.</p>
      ) : null}
      <p className="detalhe">Crescimento médio por ano, com preços mensais ajustados a divisões e dividendos, na moeda de cada ação e antes de impostos. Fonte: Digrin, lida uma vez por mês; os dados podem ter falhas. A média usa os últimos 10 anos ou o período disponível, se tiver pelo menos 3, e deixa de fora saltos de mais de 5 vezes num mês. Estas são empresas que correram bem até hoje: usar o passado tende a dar estimativas otimistas, e nada garante que se repita.</p>
    </>
  )
}
