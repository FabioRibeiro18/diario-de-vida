import { formatarEuros } from '../compras/lista'
import { formatarData } from '../dados/resumoDia'
import { analisarGastos, detetarRecorrentes } from './analise'
import type { EstadoFinancas } from './movimentos'

const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const nomeMes = (mes: string) => FORMATO_MES.format(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 1))

export function AnaliseGastos({ estado, hoje }: { estado: EstadoFinancas; hoje: string }) {
  const a = analisarGastos(estado, hoje)
  if (!a) return null
  const recorrentes = detetarRecorrentes(estado)
  const totalRecorrente = recorrentes.reduce((s, r) => s + r.valor, 0)
  const subiram = recorrentes.filter((r) => r.subiu)

  return (
    <div className="dia-colunas analise-gastos">
      <section className="cartao dia-principal" aria-label="Como vai o mês">
        <h3>Como vai {nomeMes(a.mes)}</h3>
        <p className="valor">{formatarEuros(a.gasto)}{a.completo ? null : <small> até dia {a.ateDia}</small>}</p>
        {!a.completo && a.previsao !== null ? <p className="detalhe">Previsão para o fim do mês: <strong>{formatarEuros(a.previsao)}</strong>{a.mediaAnterior !== null ? `, para uma média de ${formatarEuros(a.mediaAnterior)}` : ''}.</p> : null}
        {a.completo && a.mediaAnterior !== null ? <p className="detalhe">A média dos meses anteriores é {formatarEuros(a.mediaAnterior)}.</p> : null}
        {a.alertas.length ? (
          <ul className="lista-linhas">
            {a.alertas.map((x) => (
              <li key={x.categoria} className={`movimento alerta-${x.tipo}`}>
                <div className="item-nome">
                  <span>{x.categoria}</span>
                  <small>{x.tipo === 'acima' ? 'Acima do costume' : 'Quase no valor habitual, e o mês ainda não acabou'} · média {formatarEuros(x.media)}</small>
                </div>
                <strong>{formatarEuros(x.gasto)}</strong>
              </li>
            ))}
          </ul>
        ) : <p className="detalhe">Nenhuma categoria acima do costume.</p>}
      </section>
      {recorrentes.length ? (
        <section className="cartao dia-lateral" aria-label="Despesas recorrentes">
          <h3>Despesas recorrentes</h3>
          <p className="detalhe">{recorrentes.length} detetadas nos extratos, cerca de {formatarEuros(totalRecorrente)} por mês.</p>
          {subiram.length ? <p role="status" className="alerta-subiu">{subiram.map((r) => `${r.nome} subiu de ${formatarEuros(r.anterior)} para ${formatarEuros(r.valor)}`).join(' · ')}</p> : null}
          <ul className="lista-linhas">
            {recorrentes.slice(0, 10).map((r) => (
              <li key={r.chave} className="movimento">
                <div className="item-nome">
                  <span>{r.nome}</span>
                  <small>Próxima por volta de {formatarData(r.proxima)}</small>
                </div>
                <strong>{formatarEuros(r.valor)}</strong>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
