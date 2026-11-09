import { useState } from 'react'
import type { DiaDatado } from './pesoSono'
import { BANCO_INICIO, diasDoMes, formatarHoras, formatarSaldo } from './trabalho'

type Props = {
  todosOsDias: DiaDatado[]
  hoje: string
  onAbrir: (data: string) => void
}

const NOME_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const NOME_DIA = new Intl.DateTimeFormat('pt-PT', { weekday: 'short', day: 'numeric' })

function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function TrabalhoHistorico({ todosOsDias, hoje, onAbrir }: Props) {
  const mesAtual = hoje.slice(0, 7)
  const [mes, setMes] = useState(mesAtual)
  const { linhas, trabalhado, saldo, contados } = diasDoMes(todosOsDias, mes)
  const [a, m] = mes.split('-').map(Number)
  const nomeMes = NOME_MES.format(new Date(a, m - 1, 1))

  return (
    <section className="cartao largo">
      <div className="momento-topo">
        <h3>Registos de trabalho</h3>
        <div className="acoes">
          <button type="button" className="secundario quadrado" aria-label="Mês anterior" disabled={mes <= BANCO_INICIO.slice(0, 7)} onClick={() => setMes(somarMeses(mes, -1))}>‹</button>
          <span aria-live="polite">{nomeMes}</span>
          <button type="button" className="secundario quadrado" aria-label="Mês seguinte" disabled={mes >= mesAtual} onClick={() => setMes(somarMeses(mes, 1))}>›</button>
        </div>
      </div>
      {linhas.length === 0 ? <p className="vazio">Sem registos de trabalho em {nomeMes}.</p> : (
        <div className="tabela-rolar">
          <table className="tabela-orcamento">
            <thead>
              <tr><th scope="col">Dia</th><th scope="col">Entrada</th><th scope="col">Almoço</th><th scope="col">Saída</th><th scope="col">Horas</th><th scope="col">Saldo</th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.data}>
                  <th scope="row">
                    <button type="button" className="ligacao" aria-label={`Abrir ${l.data}`} onClick={() => onAbrir(l.data)}>
                      {NOME_DIA.format(new Date(`${l.data}T12:00`))}
                    </button>
                  </th>
                  <td>{l.entrada || '—'}</td>
                  <td>{formatarHoras(l.almoco)}</td>
                  <td>{l.saida || '—'}</td>
                  <td>{l.dia && !l.dia.invalido ? formatarHoras(l.dia.trabalhado) : '—'}</td>
                  <td className={l.dia?.invalido ? 'erro' : undefined}>
                    {!l.dia ? 'falta saída' : l.dia.invalido ? 'inválido' : formatarSaldo(l.dia.saldo)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="linha-total">
                <th scope="row">{contados} {contados === 1 ? 'dia' : 'dias'}</th>
                <td /><td /><td />
                <td>{formatarHoras(trabalhado)}</td>
                <td>{formatarSaldo(saldo)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  )
}
