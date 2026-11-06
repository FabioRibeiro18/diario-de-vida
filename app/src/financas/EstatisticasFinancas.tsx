import { useState } from 'react'
import { formatarEuros } from '../compras/lista'
import { anosDe, categoriaPorMes, categoriasQueSubiram, despesasPorCategoria, maioresComerciantes, matrizCategorias, movimentosDaCategoria, resumoPeriodo } from './estatisticas'
import { Seccao } from './Seccao'
import type { EstadoFinancas, Tipo } from './movimentos'
import { estadoInvestimentos, evolucao, type Orcamento } from './orcamento'
import { EvolucaoCarteira, RendimentosDespesas } from './OrcamentoView'

const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'short', year: '2-digit' })
const nomeMes = (mes: string) => FORMATO_MES.format(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 1))
const PCT = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 })
const pct = (n: number) => `${PCT.format(n)}%`
const comSinal = (c: number) => `${c >= 0 ? '+' : '−'}${formatarEuros(Math.abs(c))}`

export function EstatisticasFinancas({ estado, orc, hoje }: { estado: EstadoFinancas; orc: Orcamento; hoje: string }) {
  const todos = evolucao(estado, orc)
  const anos = anosDe(todos.map((m) => m.mes))
  const [escolhido, setEscolhido] = useState<string | null | undefined>(undefined)
  // abre no ano mais recente; null é "Tudo"
  const ano = escolhido === undefined ? anos[anos.length - 1] ?? null : escolhido
  const [categoria, setCategoria] = useState<string | null>(null)
  const [tipoMatriz, setTipoMatriz] = useState<Tipo>('despesa')
  const [naMatriz, setNaMatriz] = useState<string | null>(null)

  const meses = todos.filter((m) => !ano || m.mes.startsWith(ano))
  const r = resumoPeriodo(meses)
  const categorias = despesasPorCategoria(estado, ano)
  const maiorCategoria = Math.max(1, ...categorias.map((c) => c.centimos))
  const aberta = categorias.find((c) => c.categoria === categoria)?.categoria ?? categorias[0]?.categoria ?? null
  const porMes = aberta ? categoriaPorMes(estado, aberta, ano) : []
  const maiorMes = Math.max(1, ...porMes.map((m) => m.centimos))
  const comerciantes = maioresComerciantes(estado, ano)
  const maiorComerciante = Math.max(1, ...comerciantes.map((c) => c.centimos))
  const subiram = categoriasQueSubiram(estado, ano, hoje)
  const daFolha = meses.filter((m) => m.origem === 'folha').length
  const matriz = matrizCategorias(estado, ano, tipoMatriz)
  const abertaMatriz = matriz.linhas.some((l) => l.categoria === naMatriz) ? naMatriz : null
  const movimentos = abertaMatriz ? movimentosDaCategoria(estado, abertaMatriz, ano, tipoMatriz) : []

  if (!todos.length && !orc.historicoCarteira?.length) {
    return <p className="vazio">Ainda não há dados. Importa extratos em Finanças, ou o Budget no separador Orçamento.</p>
  }

  return (
    <>
      {anos.length ? (
        <div className="navegacao" role="group" aria-label="Período">
          {anos.map((a) => <button type="button" className="separador" key={a} aria-pressed={ano === a} onClick={() => setEscolhido(a)}>{a}</button>)}
          {anos.length > 1 ? <button type="button" className="separador" aria-pressed={ano === null} onClick={() => setEscolhido(null)}>Tudo</button> : null}
        </div>
      ) : null}

      {meses.length ? (
        <section className="cartao bloco-financas">
          <h3>Resumo</h3>
          <dl className="resumo-bloco">
            <div><dt>Entradas por mês</dt><dd>{formatarEuros(r.mediaEntradas)}</dd></div>
            <div><dt>Despesas por mês</dt><dd>{formatarEuros(r.mediaDespesas)}</dd></div>
            <div><dt>Diferença no período</dt><dd>{comSinal(r.diferenca)}</dd></div>
            <div><dt>Taxa de poupança</dt><dd>{pct(r.taxa)}</dd></div>
            {r.melhor ? <div><dt>Melhor mês</dt><dd>{nomeMes(r.melhor.mes)} · {comSinal(r.melhor.diferenca)}</dd></div> : null}
            {r.pior ? <div><dt>Mês mais difícil</dt><dd>{nomeMes(r.pior.mes)} · {comSinal(r.pior.diferenca)}</dd></div> : null}
          </dl>

          <h4>Rendimentos e despesas</h4>
          <RendimentosDespesas meses={meses} />
          <div className="tabela-rolar">
            <table className="tabela-orcamento">
              <thead><tr><th scope="col">Mês</th><th scope="col">Rendimentos</th><th scope="col">Despesas</th><th scope="col">Diferença</th><th scope="col">Poupança</th></tr></thead>
              <tbody>
                {meses.map((m) => (
                  <tr key={m.mes}>
                    <th scope="row">{nomeMes(m.mes)}</th>
                    <td>{formatarEuros(m.entradas)}</td>
                    <td>{formatarEuros(m.despesas)}</td>
                    <td>{comSinal(m.diferenca)}</td>
                    <td>{m.entradas > 0 ? pct((m.diferenca / m.entradas) * 100) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {daFolha ? <p className="detalhe">{daFolha === 1 ? '1 mês vem' : `${daFolha} meses vêm`} do ficheiro Budget; os restantes, dos extratos. As categorias e os comerciantes só existem nos extratos, por isso os totais podem ser diferentes.</p> : null}
        </section>
      ) : null}

      {categorias.length ? (
        <section className="cartao bloco-financas">
          <h3>Para onde vai o dinheiro</h3>
          <ul className="barras barras-botoes">
            {categorias.map((c) => (
              <li key={c.categoria}>
                <button type="button" aria-pressed={aberta === c.categoria} onClick={() => setCategoria(c.categoria)}>
                  <span className="barras-rotulo"><span>{c.categoria}</span><strong>{formatarEuros(c.centimos)} · {pct(c.pct)}</strong></span>
                  <span className="barra" aria-hidden="true"><i style={{ width: `${(c.centimos / maiorCategoria) * 100}%` }} /></span>
                </button>
              </li>
            ))}
          </ul>
          {aberta ? (
            <>
              <h4>{aberta}, mês a mês</h4>
              <div className="barras-area barras-simples" role="img" aria-label={`${aberta} por mês: ${porMes.map((m) => `${nomeMes(m.mes)} ${formatarEuros(m.centimos)}`).join(', ')}`}>
                {porMes.map((m) => (
                  <div className="barras-grupo" key={m.mes} title={`${nomeMes(m.mes)}: ${formatarEuros(m.centimos)}`}>
                    <div className="barras-par"><i className="cor-entradas" style={{ height: `${(m.centimos / maiorMes) * 100}%` }} /></div>
                    <small>{nomeMes(m.mes)}</small>
                  </div>
                ))}
              </div>
              <p className="detalhe">Média de {formatarEuros(categorias.find((c) => c.categoria === aberta)?.mediaMes ?? 0)} por mês com extrato.</p>
            </>
          ) : null}
        </section>
      ) : meses.length ? <section className="cartao bloco-financas"><p className="vazio">Importa extratos para veres as despesas por categoria.</p></section> : null}

      {matriz.meses.length ? (
        <section className="cartao bloco-financas">
          <Seccao id="fin-categorias" titulo="Por categoria">
            <div className="navegacao" role="group" aria-label="Despesas ou entradas">
              <button type="button" className="separador" aria-pressed={tipoMatriz === 'despesa'} onClick={() => setTipoMatriz('despesa')}>Despesas</button>
              <button type="button" className="separador" aria-pressed={tipoMatriz === 'entrada'} onClick={() => setTipoMatriz('entrada')}>Entradas</button>
            </div>
            <div className="tabela-rolar">
              <table className="tabela-orcamento tabela-grelha">
                <thead><tr><th scope="col">Categoria</th>{matriz.meses.map((m) => <th scope="col" key={m}>{nomeMes(m)}</th>)}<th scope="col">Total</th><th scope="col">Média</th><th scope="col">%</th></tr></thead>
                <tbody>
                  {matriz.linhas.map((l) => (
                    <tr key={l.categoria}>
                      <th scope="row"><button type="button" className="botao-categoria" aria-pressed={abertaMatriz === l.categoria} onClick={() => setNaMatriz(abertaMatriz === l.categoria ? null : l.categoria)}>{l.categoria}</button></th>
                      {l.porMes.map((v, i) => <td key={matriz.meses[i]}>{v ? formatarEuros(v) : '—'}</td>)}
                      <td><strong>{formatarEuros(l.total)}</strong></td>
                      <td>{formatarEuros(l.media)}</td>
                      <td>{matriz.total ? pct((l.total / matriz.total) * 100) : '—'}</td>
                    </tr>
                  ))}
                  <tr className="linha-total"><th scope="row">Total</th>{matriz.totais.map((v, i) => <td key={matriz.meses[i]}>{formatarEuros(v)}</td>)}<td>{formatarEuros(matriz.total)}</td><td>{formatarEuros(Math.round(matriz.total / matriz.meses.length))}</td><td /></tr>
                </tbody>
              </table>
            </div>
            <p className="detalhe">Valores dos extratos, sem transferências internas nem o que marcaste para ignorar. Carrega numa categoria para veres os movimentos.</p>
            {abertaMatriz ? (
              <>
                <h4>{abertaMatriz}: {movimentos.length} {movimentos.length === 1 ? 'movimento' : 'movimentos'}</h4>
                <div className="tabela-rolar">
                  <table className="tabela-orcamento">
                    <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Valor</th></tr></thead>
                    <tbody>{movimentos.map((m) => <tr key={m.id}><td>{m.data.split('-').reverse().join('/')}</td><th scope="row">{m.comerciante}</th><td>{formatarEuros(Math.abs(m.centimos))}</td></tr>)}</tbody>
                  </table>
                </div>
              </>
            ) : null}
          </Seccao>
        </section>
      ) : null}

      {subiram?.linhas.length ? (
        <section className="cartao bloco-financas">
          <h3>O que subiu em {nomeMes(subiram.mes)}</h3>
          <p className="detalhe">Comparado com a média dos meses anteriores do período.</p>
          <ul className="itens">
            {subiram.linhas.map((l) => (
              <li key={l.categoria}>
                <span className="item-nome">{l.categoria}</span>
                <small>{formatarEuros(l.centimos)}, média {formatarEuros(l.media)}</small>
                <strong>{comSinal(l.diferenca)}</strong>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {comerciantes.length ? (
        <section className="cartao bloco-financas">
          <h3>Onde se gasta mais</h3>
          <ul className="barras">
            {comerciantes.map((c) => (
              <li key={c.nome}>
                <div className="barras-rotulo"><span>{c.nome} <small>({c.vezes} {c.vezes === 1 ? 'vez' : 'vezes'})</small></span><strong>{formatarEuros(c.centimos)}</strong></div>
                <div className="barra" aria-hidden="true"><i style={{ width: `${(c.centimos / maiorComerciante) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {orc.investimentos.length ? (
        <section className="cartao bloco-financas">
          <h3>Investimentos</h3>
          <dl className="resumo-bloco">
            <div><dt>Valor total</dt><dd>{formatarEuros(estadoInvestimentos(orc).total)}</dd></div>
            {estadoInvestimentos(orc).comMedia ? <div><dt>Ganho ou perda</dt><dd>{comSinal(estadoInvestimentos(orc).ganho)}</dd></div> : null}
          </dl>
          <EvolucaoCarteira pontos={orc.historicoCarteira ?? []} />
        </section>
      ) : null}
    </>
  )
}
