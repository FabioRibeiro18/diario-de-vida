import { useState, type FormEvent } from 'react'
import type { DayData } from './dayStore'
import type { DiaDatado } from './pesoSono'
import { HUMORES_TRABALHO, bancoDeHoras, calcularDia, formatarHoras, formatarSaldo, saidaIdeal } from './trabalho'

type Props = {
  dia: DayData
  todosOsDias: DiaDatado[]
  horaAgora: () => string
  onGuardar: (patch: DayData) => void
}

const CAMPOS = ['workStart', 'workEnd', 'lunchStart', 'lunchEnd', 'workMood', 'workFocus', 'workNotes'] as const
type Campo = (typeof CAMPOS)[number]

function lerCampo(dia: DayData, campo: Campo): string {
  const v = dia[campo]
  return typeof v === 'string' || typeof v === 'number' ? String(v) : ''
}

function FormTrabalho({ dia, horaAgora, onGuardar }: Omit<Props, 'todosOsDias'>) {
  const [form, setForm] = useState(() => Object.fromEntries(CAMPOS.map((c) => [c, lerCampo(dia, c)])) as Record<Campo, string>)
  const mudar = (campo: Campo, valor: string) => setForm((f) => ({ ...f, [campo]: valor }))

  function submeter(e: FormEvent) {
    e.preventDefault()
    const patch = Object.fromEntries(CAMPOS.filter((c) => form[c] !== lerCampo(dia, c)).map((c) => [c, form[c]]))
    if (Object.keys(patch).length) onGuardar(patch)
  }

  const humores = form.workMood && !HUMORES_TRABALHO.includes(form.workMood) ? [form.workMood, ...HUMORES_TRABALHO] : HUMORES_TRABALHO

  return (
    <form className="form-campos" onSubmit={submeter}>
      <div className="campo-hora">
        <label>Entrada<input name="entrada" type="time" autoComplete="off" value={form.workStart} onChange={(e) => mudar('workStart', e.target.value)} /></label>
        <button type="button" className="secundario" aria-label="Marcar entrada agora" onClick={() => mudar('workStart', horaAgora())}>Agora</button>
      </div>
      <div className="campo-hora">
        <label>Saída<input name="saida" type="time" autoComplete="off" value={form.workEnd} onChange={(e) => mudar('workEnd', e.target.value)} /></label>
        <button type="button" className="secundario" aria-label="Marcar saída agora" onClick={() => mudar('workEnd', horaAgora())}>Agora</button>
      </div>
      <label>Início do almoço<input name="almoco-inicio" type="time" autoComplete="off" value={form.lunchStart} onChange={(e) => mudar('lunchStart', e.target.value)} /></label>
      <label>Fim do almoço<input name="almoco-fim" type="time" autoComplete="off" value={form.lunchEnd} onChange={(e) => mudar('lunchEnd', e.target.value)} /></label>
      <label>
        Como correu
        <select name="humor" value={form.workMood} onChange={(e) => mudar('workMood', e.target.value)}>
          <option value="">Sem registo</option>
          {humores.map((h) => <option key={h} value={h}>{h}</option>)}
        </select>
      </label>
      <label>Foco (1 a 10)<input name="foco" type="number" min="1" max="10" autoComplete="off" value={form.workFocus} onChange={(e) => mudar('workFocus', e.target.value)} /></label>
      <label className="campo-inteiro">Notas<textarea name="notas" rows={3} autoComplete="off" value={form.workNotes} onChange={(e) => mudar('workNotes', e.target.value)} /></label>
      <button type="submit" className="secundario campo-inteiro">Guardar trabalho</button>
    </form>
  )
}

export function TrabalhoCard({ dia, todosOsDias, horaAgora, onGuardar }: Props) {
  const hoje = calcularDia(dia)
  const ideal = saidaIdeal(dia)
  const banco = bancoDeHoras(todosOsDias)

  return (
    <section className="cartao largo">
      <h3>Trabalho</h3>
      <div className="resumo-trabalho">
        <div>
          <p className="valor">{hoje ? formatarHoras(hoje.trabalhado) : '—'} {hoje ? <small>horas</small> : null}</p>
          {hoje?.etiqueta ? <p className="detalhe">{hoje.etiqueta}</p> : null}
          {hoje?.invalido ? <p className="erro detalhe">A saída é antes do fim do tempo de almoço e não conta para o banco de horas.</p> : null}
        </div>
        <div>
          <p className="valor">{hoje ? formatarSaldo(hoje.saldo) : '—'}</p>
          <p className="detalhe">Saldo do dia</p>
        </div>
        <div>
          <p className="valor">{ideal ?? '—'}</p>
          <p className="detalhe">Saída ideal</p>
        </div>
        <div>
          <p className="valor">{formatarSaldo(banco.totalMin)}</p>
          <p className="detalhe">Banco de horas em {banco.dias} {banco.dias === 1 ? 'dia' : 'dias'}</p>
        </div>
      </div>
      <FormTrabalho
        key={CAMPOS.map((c) => lerCampo(dia, c)).join('|')}
        dia={dia}
        horaAgora={horaAgora}
        onGuardar={onGuardar}
      />
    </section>
  )
}
