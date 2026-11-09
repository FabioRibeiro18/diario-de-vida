import { useState, type ReactNode } from 'react'
import { formatarEuros } from '../compras/lista'
import { formatarData } from '../dados/resumoDia'
import { analisarGastos, detetarRecorrentes } from './analise'
import type { EstadoFinancas } from './movimentos'

const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const nomeMes = (mes: string) => FORMATO_MES.format(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 1))

// children: a lista de despesas por categoria, que fica na coluna principal (antes ficava por baixo
// da coluna das recorrentes, que é comprida, e quase não se via).
// as recorrentes mais caras; as restantes abrem com «Ver todas»
const MOSTRAR = 3

export function AnaliseGastos({ estado, hoje, children }: { estado: EstadoFinancas; hoje: string; children?: ReactNode }) {
  const [todas, setTodas] = useState(false)
  const a = analisarGastos(estado, hoje)
  if (!a) return <>{children}</>
  const recorrentes = detetarRecorrentes(estado, hoje)
  const totalRecorrente = recorrentes.reduce((s, r) => s + r.valor, 0)
  const subiram = recorrentes.filter((r) => r.subiu)

  return (
    <div className="dia-colunas analise-gastos">
      <div className="dia-principal">
      <section className="cartao" aria-label="Como vai o mês">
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
      {children}
      </div>
      {recorrentes.length ? (
        <section className="cartao dia-lateral" aria-label="Despesas recorrentes">
          <h3>Despesas recorrentes</h3>
          <p className="detalhe">{recorrentes.length} detetadas nos extratos, cerca de {formatarEuros(totalRecorrente)} por mês.</p>
          {subiram.length ? <p role="status" className="alerta-subiu">{subiram.map((r) => `${r.nome} subiu de ${formatarEuros(r.anterior)} para ${formatarEuros(r.valor)}`).join(' · ')}</p> : null}
          <ul className="lista-linhas">
            {[...recorrentes].sort((x, y) => y.valor - x.valor).slice(0, todas ? recorrentes.length : MOSTRAR).map((r) => (
              <li key={r.chave} className="movimento">
                <div className="item-nome">
                  <span>{r.nome}</span>
                  <small>Próxima por volta de {formatarData(r.proxima)}</small>
                </div>
                <strong>{formatarEuros(r.valor)}</strong>
              </li>
            ))}
          </ul>
          {recorrentes.length > MOSTRAR ? (
            <div className="acoes">
              <button type="button" className="secundario" aria-expanded={todas} onClick={() => setTodas(!todas)}>
                {todas ? 'Mostrar só as maiores' : `Ver todas (${recorrentes.length})`}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
