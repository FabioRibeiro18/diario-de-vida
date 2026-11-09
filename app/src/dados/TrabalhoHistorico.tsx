import { useState, type FormEvent } from 'react'
import type { DayData } from './dayStore'
import type { DiaDatado } from './pesoSono'
import { AUSENCIAS, BANCO_INICIO, diasDoMes, diasUteis, feriasNoAno, formatarHoras, formatarSaldo, type Ausencia, type LinhaTrabalho } from './trabalho'

type Props = {
  todosOsDias: DiaDatado[]
  hoje: string
  onAbrir: (data: string) => void
  onMarcar: (datas: string[], patch: DayData) => void
}

const NOME_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const NOME_DIA = new Intl.DateTimeFormat('pt-PT', { weekday: 'short', day: 'numeric' })

function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function saldoDaLinha(l: LinhaTrabalho): string {
  if (l.dia?.ausencia === 'ferias') return 'férias'
  if (l.dia?.ausencia === 'folga') return `folga ${formatarSaldo(l.dia.saldo)}`
  if (!l.dia) return 'falta saída'
  return l.dia.invalido ? 'inválido' : formatarSaldo(l.dia.saldo)
}

function MarcarPeriodo({ hoje, onMarcar }: Pick<Props, 'hoje' | 'onMarcar'>) {
  const [de, setDe] = useState(hoje)
  const [ate, setAte] = useState(hoje)
  const [tipo, setTipo] = useState<Ausencia | ''>('ferias')
  const [feito, setFeito] = useState('')
  const datas = de && ate && de <= ate ? diasUteis(de, ate) : []

  function submeter(e: FormEvent) {
    e.preventDefault()
    if (!datas.length) return
    onMarcar(datas, { workOff: tipo })
    const nome = tipo ? AUSENCIAS.find((a) => a.valor === tipo)!.nome : 'dia de trabalho'
    setFeito(`${datas.length} ${datas.length === 1 ? 'dia marcado' : 'dias marcados'} como ${nome.toLowerCase()}.`)
  }

  return (
    <details className="seccao">
      <summary>Marcar férias ou folgas num período</summary>
      <form className="form-campos" onSubmit={submeter}>
        <label>De<input name="periodo-de" type="date" min={BANCO_INICIO} value={de} onChange={(e) => { setDe(e.target.value); setFeito('') }} /></label>
        <label>Até<input name="periodo-ate" type="date" min={de || BANCO_INICIO} value={ate} onChange={(e) => { setAte(e.target.value); setFeito('') }} /></label>
        <label>Marcar como
          <select name="periodo-tipo" value={tipo} onChange={(e) => { setTipo(e.target.value as Ausencia | ''); setFeito('') }}>
            {AUSENCIAS.map((a) => <option key={a.valor} value={a.valor}>{a.nome}</option>)}
            <option value="">Dia de trabalho (desmarcar)</option>
          </select>
        </label>
        <button type="submit" className="secundario" disabled={!datas.length}>
          {datas.length ? `Marcar ${datas.length} ${datas.length === 1 ? 'dia útil' : 'dias úteis'}` : 'Escolhe as datas'}
        </button>
        {feito ? <p role="status" className="detalhe campo-inteiro">{feito}</p> : null}
      </form>
    </details>
  )
}

export function TrabalhoHistorico({ todosOsDias, hoje, onAbrir, onMarcar }: Props) {
  const mesAtual = hoje.slice(0, 7)
  const [mes, setMes] = useState(mesAtual)
  const { linhas, trabalhado, saldo, contados, folgas, ferias } = diasDoMes(todosOsDias, mes)
  const [a, m] = mes.split('-').map(Number)
  const nomeMes = NOME_MES.format(new Date(a, m - 1, 1))
  const feriasAno = feriasNoAno(todosOsDias, String(a))
  const extras = [folgas ? `${folgas} ${folgas === 1 ? 'folga' : 'folgas'}` : '', ferias ? `${ferias} de férias` : ''].filter(Boolean).join(' · ')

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
      <p className="detalhe">Férias em {a}: {feriasAno} {feriasAno === 1 ? 'dia' : 'dias'} até hoje</p>
      {linhas.length === 0 ? <p className="vazio">Sem registos de trabalho em {nomeMes}.</p> : (
        <div className="tabela-rolar">
          <table className="tabela-orcamento">
            <thead>
              <tr><th scope="col">Dia</th><th scope="col">Entrada</th><th scope="col">Almoço</th><th scope="col">Saída</th><th scope="col">Horas</th><th scope="col">Saldo</th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const ausente = !!l.dia?.ausencia
                return (
                  <tr key={l.data}>
                    <th scope="row">
                      <button type="button" className="ligacao" aria-label={`Abrir ${l.data}`} onClick={() => onAbrir(l.data)}>
                        {NOME_DIA.format(new Date(`${l.data}T12:00`))}
                      </button>
                    </th>
                    <td>{ausente ? '' : l.entrada || '—'}</td>
                    <td>{ausente ? '' : formatarHoras(l.almoco)}</td>
                    <td>{ausente ? '' : l.saida || '—'}</td>
                    <td>{ausente ? '' : l.dia && !l.dia.invalido ? formatarHoras(l.dia.trabalhado) : '—'}</td>
                    <td className={l.dia?.invalido ? 'erro' : undefined}>{saldoDaLinha(l)}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="linha-total">
                <th scope="row">{contados} {contados === 1 ? 'dia' : 'dias'}{extras ? <small> · {extras}</small> : null}</th>
                <td /><td /><td />
                <td>{formatarHoras(trabalhado)}</td>
                <td>{formatarSaldo(saldo)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <MarcarPeriodo hoje={hoje} onMarcar={onMarcar} />
    </section>
  )
}
