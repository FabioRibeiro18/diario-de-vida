import { formatarEuros } from '../compras/lista'
import type { EstadoFinancas } from './movimentos'
import { estadoInvestimentos, estadoObjetivos, evolucao, ritmoDoObjetivo, type Orcamento } from './orcamento'

// Só o estado das coisas, sem nada para preencher
export function VistaSimples({ estado, orc, hoje }: { estado: EstadoFinancas; orc: Orcamento; hoje: string }) {
  const meses = evolucao(estado, orc)
  const objetivos = estadoObjetivos(orc, meses).filter((o) => o.alvo > 0)
  const inv = estadoInvestimentos(orc)
  const ultimo = meses[meses.length - 1]
  const guardado = objetivos.reduce((s, o) => s + o.guardado, 0)
  const falta = objetivos.reduce((s, o) => s + o.falta, 0)
  const porConfirmar = objetivos.reduce((s, o) => s + o.linhas.reduce((t, l) => t + (l.confirmado ? 0 : l.sugestao), 0), 0)

  if (!objetivos.length && !orc.investimentos.length && !ultimo) {
    return <p className="vazio">Ainda não há dados neste computador. Abre aqui as Finanças partilhadas com o código, ou repõe uma cópia.</p>
  }
  return (
    <>
      <section className="faixa" aria-label="Como estamos">
        <div><span>Guardado para objetivos</span><strong>{formatarEuros(guardado)}</strong></div>
        <div><span>Falta para os objetivos</span><strong>{formatarEuros(falta)}</strong></div>
        <div><span>Investimentos</span><strong>{formatarEuros(inv.total)}</strong></div>
        <div><span>Poupança do último mês</span><strong>{formatarEuros(ultimo?.poupanca ?? 0)}</strong></div>
      </section>
      {objetivos.length ? (
        <section className="cartao bloco-financas">
          <h3>Objetivos</h3>
          {porConfirmar > 0 ? <p className="detalhe">Por confirmar: {formatarEuros(porConfirmar)} da poupança ainda não foi posto de lado em nenhum objetivo. Confirma em Orçamento → Objetivos, vista «Guardado no mês».</p> : null}
          <ul className="itens objetivos-simples">
            {objetivos.map((o) => {
              const ritmo = ritmoDoObjetivo(o, hoje)
              return (
                <li key={o.id}>
                  <span className="item-nome">{o.nome}</span>
                  <progress max={1} value={o.progresso} aria-label={`Progresso de ${o.nome}`} />
                  <strong>{Math.round(o.progresso * 100)}%</strong>
                  <small>{o.falta === 0 ? 'Cumprido' : ritmo?.atrasado ? `Atrasado: precisa de ${formatarEuros(ritmo.porMes)} por mês` : `Faltam ${formatarEuros(o.falta)}`}</small>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </>
  )
}
