import { useState, type FormEvent } from 'react'
import type { DayData } from './dayStore'
import type { DiaDatado } from './pesoSono'
import { TIPOS_EXTRA, formatarHoras, horasExtraDoMes, lerDuracao, lerHorasExtra, type TipoExtra } from './trabalho'

type Props = {
  dia: DayData
  data: string
  todosOsDias: DiaDatado[]
  onGuardar: (patch: DayData) => void
}

const nomeTipo = (t: TipoExtra) => TIPOS_EXTRA.find((x) => x.valor === t)!.nome

export function HorasExtraCard({ dia, data, todosOsDias, onGuardar }: Props) {
  const lista = lerHorasExtra(dia)
  const [tipo, setTipo] = useState<TipoExtra>('projeto')
  const [nome, setNome] = useState('')
  const [horas, setHoras] = useState('')
  const [nota, setNota] = useState('')
  const [erro, setErro] = useState('')

  const mes = horasExtraDoMes(todosOsDias, data.slice(0, 7))
  const nomesUsados = [...new Set(todosOsDias.flatMap((d) => lerHorasExtra(d.dados).map((e) => e.nome.trim())).filter(Boolean))].sort()
  const totalDia = lista.reduce((s, e) => s + e.mins, 0)

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const mins = lerDuracao(horas)
    if (!mins || mins > 24 * 60) { setErro('Indica as horas (ex.: 1:30 ou 1,5).'); return }
    const nova = { id: Date.now().toString(36), tipo, nome: nome.trim(), mins, nota: nota.trim() }
    onGuardar({ extraWork: [...lista, nova] })
    setHoras(''); setNota(''); setErro('')
  }

  function apagar(id: string) {
    if (!window.confirm('Apagar este registo de horas extra?')) return
    onGuardar({ extraWork: lista.filter((e) => e.id !== id) })
  }

  return (
    <section className="cartao largo">
      <div className="momento-topo">
        <h3>Horas extra · projeto / desenvolvimento</h3>
        {totalDia ? <p className="detalhe">Total do dia {formatarHoras(totalDia)}</p> : null}
      </div>

      {lista.length ? (
        <ul className="itens" aria-label="Horas extra do dia">
          {lista.map((e) => (
            <li key={e.id}>
              <span className="etiqueta-extra">{nomeTipo(e.tipo)}</span>
              <span className="extra-texto">
                <strong>{e.nome || '(sem nome)'}</strong>
                {e.nota ? <small>{e.nota}</small> : null}
              </span>
              <span className="extra-horas">{formatarHoras(e.mins)}</span>
              <button type="button" className="secundario quadrado" aria-label={`Apagar ${e.nome || nomeTipo(e.tipo)}`} onClick={() => apagar(e.id)}>✕</button>
            </li>
          ))}
        </ul>
      ) : <p className="detalhe">Sem horas extra registadas neste dia.</p>}

      <form className="form-campos" onSubmit={adicionar}>
        <label>Tipo
          <select name="extra-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoExtra)}>
            {TIPOS_EXTRA.map((t) => <option key={t.valor} value={t.valor}>{t.nome}</option>)}
          </select>
        </label>
        <label>Projeto / tema
          <input name="extra-nome" list="extra-nomes" autoComplete="off" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
          <datalist id="extra-nomes">{nomesUsados.map((n) => <option key={n} value={n} />)}</datalist>
        </label>
        <label>Horas
          <input name="extra-horas" inputMode="decimal" placeholder="1:30" autoComplete="off" maxLength={6} value={horas} onChange={(e) => { setHoras(e.target.value); setErro('') }} />
        </label>
        <label>Nota
          <input name="extra-nota" autoComplete="off" maxLength={200} placeholder="opcional" value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
        {erro ? <p role="alert" className="erro detalhe campo-inteiro">{erro}</p> : null}
        <button type="submit" className="secundario campo-inteiro">Adicionar horas extra</button>
      </form>

      {mes.total ? (
        <p className="detalhe">
          Este mês: <strong>{formatarHoras(mes.total)}</strong> — {mes.grupos.map((g) => `${nomeTipo(g.tipo)}${g.nome ? ` · ${g.nome}` : ''} ${formatarHoras(g.mins)}`).join(' · ')}
        </p>
      ) : null}
    </section>
  )
}
