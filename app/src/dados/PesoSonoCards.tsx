import { useState, type FormEvent } from 'react'
import type { DayData } from './dayStore'
import { formatarData } from './resumoDia'
import {
  calcularImc,
  classificarSono,
  faltaParaObjetivo,
  formatarNumero,
  horasDeSono,
  lerPeso,
  paraNumero,
  ultimosPesos,
  validarPeso,
  type DiaDatado,
} from './pesoSono'

type PesoProps = {
  dia: DayData
  historico: DiaDatado[]
  horaAgora: () => string
  onGuardar: (patch: DayData) => void
}

function FormPeso({ dia, historico, horaAgora, onGuardar }: PesoProps) {
  const atual = lerPeso(dia, historico)
  const [peso, setPeso] = useState(atual.peso)
  const [altura, setAltura] = useState(atual.altura)
  const [objetivo, setObjetivo] = useState(atual.objetivo)
  const [prazo, setPrazo] = useState(atual.prazo)
  const [erro, setErro] = useState('')

  function submeter(e: FormEvent) {
    e.preventDefault()
    const r = validarPeso({ peso, altura, objetivo, prazo }, atual, horaAgora())
    if ('erro' in r) {
      setErro(r.erro)
      return
    }
    setErro('')
    if (Object.keys(r.patch).length) onGuardar(r.patch)
  }

  return (
    <form className="form-campos" onSubmit={submeter}>
      <label>Peso (kg)<input name="peso" inputMode="decimal" autoComplete="off" value={peso} onChange={(e) => setPeso(e.target.value)} /></label>
      <label>Altura (cm)<input name="altura" inputMode="numeric" autoComplete="off" value={altura} onChange={(e) => setAltura(e.target.value)} /></label>
      <label>Objetivo (kg)<input name="objetivo" inputMode="decimal" autoComplete="off" value={objetivo} onChange={(e) => setObjetivo(e.target.value)} /></label>
      <label>Objetivo até<input name="prazo" type="date" autoComplete="off" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></label>
      {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
      <button type="submit" className="secundario campo-inteiro">Guardar peso</button>
    </form>
  )
}

export function PesoCard(props: PesoProps) {
  const { dia, historico } = props
  const atual = lerPeso(dia, historico)
  const numero = paraNumero(atual.peso)
  const imc = calcularImc(atual.peso, atual.altura)
  const falta = faltaParaObjetivo(atual.peso, atual.objetivo)
  const anteriores = ultimosPesos(historico, 5)

  return (
    <section className="cartao">
      <h3>Peso</h3>
      <p className="valor">{numero ? formatarNumero(numero) : '—'} {numero ? <small>kg</small> : null}</p>
      {imc ? <p className="detalhe">IMC {formatarNumero(imc.valor)} · {imc.categoria}</p> : null}
      {falta ? <p className="detalhe">{falta}</p> : null}
      <FormPeso key={`${atual.peso}|${atual.altura}|${atual.objetivo}|${atual.prazo}`} {...props} />
      {anteriores.length ? (
        <ul>
          {anteriores.map((a) => (
            <li className="linha" key={a.data}><small>{formatarData(a.data)}</small><span>{formatarNumero(a.peso)} kg</span></li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function FormSono({ deitar, acordar, onGuardar }: { deitar: string; acordar: string; onGuardar: (patch: DayData) => void }) {
  const [novoDeitar, setDeitar] = useState(deitar)
  const [novoAcordar, setAcordar] = useState(acordar)

  function submeter(e: FormEvent) {
    e.preventDefault()
    const patch: DayData = {}
    if (novoDeitar !== deitar) patch.bedtime = novoDeitar
    if (novoAcordar !== acordar) patch.waketime = novoAcordar
    if (Object.keys(patch).length) onGuardar(patch)
  }

  return (
    <form className="form-campos" onSubmit={submeter}>
      <label>Deitar<input name="deitar" type="time" autoComplete="off" value={novoDeitar} onChange={(e) => setDeitar(e.target.value)} /></label>
      <label>Acordar<input name="acordar" type="time" autoComplete="off" value={novoAcordar} onChange={(e) => setAcordar(e.target.value)} /></label>
      <button type="submit" className="secundario campo-inteiro">Guardar sono</button>
    </form>
  )
}

export function SonoCard({ dia, onGuardar }: { dia: DayData; onGuardar: (patch: DayData) => void }) {
  const deitar = typeof dia.bedtime === 'string' ? dia.bedtime : ''
  const acordar = typeof dia.waketime === 'string' ? dia.waketime : ''
  const horas = horasDeSono(deitar, acordar)
  const qualidade = typeof dia.sleepQual === 'string' ? dia.sleepQual : ''
  const notas = [dia.dreams, dia.sleepNotes].filter((v): v is string => typeof v === 'string' && v.trim() !== '')

  return (
    <section className="cartao">
      <h3>Sono</h3>
      <p className="valor">{horas === null ? '—' : formatarNumero(horas)} {horas === null ? null : <small>horas</small>}</p>
      {horas === null ? null : <p className="detalhe">{classificarSono(horas)}</p>}
      {qualidade ? <p className="detalhe">{qualidade}</p> : null}
      <FormSono key={`${deitar}|${acordar}`} deitar={deitar} acordar={acordar} onGuardar={onGuardar} />
      {notas.map((n, i) => <p className="detalhe diario" key={i}>{n}</p>)}
    </section>
  )
}
