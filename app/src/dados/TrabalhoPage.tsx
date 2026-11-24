import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import type { DayData, DayStore } from './dayStore'
import { TrabalhoCard } from './TrabalhoCard'
import { HorasExtraCard } from './HorasExtraCard'
import { AUSENCIAS, REGISTOS_INICIO, bancoDeHoras, calcularDia, diaSemTrabalho, diasDoMes, diasUteis, feriasNoAno, formatarHoras, formatarSaldo, type Ausencia } from './trabalho'

type Props = {
  store: DayStore
  hoje: string
}

const NOME_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const NOME_DIA = new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })
const SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

function horaAgora() {
  return new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
}

function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function diasDoCalendario(mes: string): (string | null)[] {
  const [a, m] = mes.split('-').map(Number)
  const vazios = (new Date(a, m - 1, 1).getDay() + 6) % 7
  const total = new Date(a, m, 0).getDate()
  return [
    ...Array.from({ length: vazios }, () => null),
    ...Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`),
  ]
}

function textoDoDia(d: DayData, data: string, hoje: string): { horas: string; detalhe: string } {
  const dia = calcularDia(d, data)
  const livre = diaSemTrabalho(data)
  // Ao fim de semana ou feriado, só aparecem horas se houver um dia de trabalho válido
  if (livre && !dia?.ausencia && (!dia || dia.invalido)) return livre === 'Descanso' ? { horas: 'Descanso', detalhe: '' } : { horas: 'Feriado', detalhe: livre }
  if (dia?.ausencia === 'folga') return { horas: 'Folga', detalhe: formatarSaldo(dia.saldo) }
  if (dia?.ausencia === 'ferias') return { horas: 'Férias', detalhe: '' }
  if (dia) return dia.invalido ? { horas: 'inválido', detalhe: '' } : { horas: formatarHoras(dia.trabalhado), detalhe: formatarSaldo(dia.saldo) }
  if (typeof d.workStart === 'string' && d.workStart) return { horas: d.workStart, detalhe: data === hoje ? 'a trabalhar' : 'falta saída' }
  return { horas: '', detalhe: '' }
}

function MarcarPeriodo({ hoje, onMarcar }: { hoje: string; onMarcar: (datas: string[], patch: DayData) => void }) {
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
    <section className="cartao largo">
      <h3>Marcar férias ou folgas num período</h3>
      <form className="form-campos" onSubmit={submeter}>
        <label>De<input name="periodo-de" type="date" min={REGISTOS_INICIO} value={de} onChange={(e) => { setDe(e.target.value); setFeito('') }} /></label>
        <label>Até<input name="periodo-ate" type="date" min={de || REGISTOS_INICIO} value={ate} onChange={(e) => { setAte(e.target.value); setFeito('') }} /></label>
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
    </section>
  )
}

export function TrabalhoPage({ store, hoje }: Props) {
  useSyncExternalStore(store.subscribe, store.version)
  const mesAtual = hoje.slice(0, 7)
  const [mes, setMes] = useState(mesAtual)
  const [data, setData] = useState(hoje)
  const [anoMes, numMes] = mes.split('-').map(Number)
  const fimDoMes = `${mes}-${String(new Date(anoMes, numMes, 0).getDate()).padStart(2, '0')}`
  const ate = fimDoMes > hoje ? fimDoMes : hoje

  useEffect(() => {
    void store.refresh(REGISTOS_INICIO, ate)
  }, [store, ate])

  const ateHoje = store.daysBetween(REGISTOS_INICIO, hoje)
  const banco = bancoDeHoras(ateHoje)
  const doMes = diasDoMes(ateHoje, mes)
  const [ano, m] = mes.split('-').map(Number)
  const nomeMes = NOME_MES.format(new Date(ano, m - 1, 1))
  const feriasAno = feriasNoAno(store.daysBetween(`${ano}-01-01`, `${ano}-12-31`), String(ano))
  const mudarMes = (n: number) => {
    const novo = somarMeses(mes, n)
    setMes(novo)
    setData(novo === mesAtual ? hoje : `${novo}-01`)
  }

  return (
    <div className="pagina-dia">
      <h2 className="titulo-pagina">Trabalho</h2>

      <section className="faixa" aria-label="Resumo do trabalho">
        <div><span>Banco de horas</span><strong className="realce">{formatarSaldo(banco.totalMin)}</strong></div>
        <div><span>Horas em {nomeMes}</span><strong>{formatarHoras(doMes.trabalhado)}</strong></div>
        <div><span>Saldo do mês</span><strong>{formatarSaldo(doMes.saldo)}</strong></div>
        <div><span>Dias trabalhados</span><strong>{doMes.contados}</strong></div>
        <div><span>Férias em {ano}</span><strong>{feriasAno} <small>{feriasAno === 1 ? 'dia' : 'dias'}</small></strong></div>
      </section>

      <section className="cartao largo">
        <div className="momento-topo">
          <h3>{nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)}</h3>
          <div className="acoes">
            <button type="button" className="secundario quadrado" aria-label="Mês anterior" disabled={mes <= REGISTOS_INICIO.slice(0, 7)} onClick={() => mudarMes(-1)}>‹</button>
            {mes !== mesAtual ? <button type="button" className="secundario" onClick={() => { setMes(mesAtual); setData(hoje) }}>Hoje</button> : null}
            <button type="button" className="secundario quadrado" aria-label="Mês seguinte" onClick={() => mudarMes(1)}>›</button>
          </div>
        </div>
        {doMes.folgas || doMes.ferias ? (
          <p className="detalhe">{[doMes.folgas ? `${doMes.folgas} ${doMes.folgas === 1 ? 'folga' : 'folgas'}` : '', doMes.ferias ? `${doMes.ferias} ${doMes.ferias === 1 ? 'dia' : 'dias'} de férias` : ''].filter(Boolean).join(' · ')}</p>
        ) : null}
        <div className="mes-grelha" role="group" aria-label="Dias do mês">
          {SEMANA.map((s) => <div key={s} className="mes-semana">{s}</div>)}
          {diasDoCalendario(mes).map((d, i) => {
            if (!d) return <div key={`v${i}`} />
            const { horas, detalhe } = textoDoDia(store.getDay(d), d, hoje)
            return (
              <button
                type="button"
                key={d}
                className={`mes-dia${d === hoje ? ' hoje' : ''}${d > hoje && !horas ? ' fora' : ''}`}
                aria-pressed={d === data}
                aria-label={`${d}${horas ? `, ${horas}` : ''}${detalhe ? `, ${detalhe}` : ''}`}
                onClick={() => setData(d)}
              >
                <span className="mes-numero">{Number(d.slice(8))}</span>
                {horas ? <span className="mes-evento">{horas}</span> : null}
                {detalhe ? <small>{detalhe}</small> : null}
              </button>
            )
          })}
        </div>
      </section>

      <h3>{NOME_DIA.format(new Date(`${data}T12:00`))}</h3>
      <TrabalhoCard
        key={data}
        dia={store.getDay(data)}
        data={data}
        todosOsDias={ateHoje}
        horaAgora={horaAgora}
        onGuardar={(patch) => store.update(data, patch)}
      />

      <HorasExtraCard
        key={`extra-${data}`}
        dia={store.getDay(data)}
        data={data}
        todosOsDias={store.daysBetween(REGISTOS_INICIO, ate)}
        onGuardar={(patch) => store.update(data, patch)}
      />

      <MarcarPeriodo hoje={hoje} onMarcar={(datas, patch) => datas.forEach((d) => store.update(d, patch))} />
    </div>
  )
}
