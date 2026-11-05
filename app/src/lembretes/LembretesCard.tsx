import { useState, type FormEvent } from 'react'
import { mensagemDeErro } from '../auth/authErrors'
import type { Prefs } from './lembretes'

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

type Props = {
  inicial: Prefs
  onGuardar: (p: Prefs) => Promise<void>
  pedirPermissao: () => Promise<boolean>
}

export function LembretesCard({ inicial, onGuardar, pedirPermissao }: Props) {
  const [p, setP] = useState(inicial)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  async function submeter(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setMensagem('')
    setAGuardar(true)
    try {
      if (p.enabled && !(await pedirPermissao())) {
        setErro('O Windows não deu permissão para notificações. Ativa-as nas definições do sistema e tenta de novo.')
        return
      }
      await onGuardar(p)
      setMensagem(p.enabled ? 'Lembretes ligados. Só aparecem com a app aberta.' : 'Lembretes desligados.')
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setAGuardar(false)
    }
  }

  return (
    <section className="cartao">
      <h3>Lembretes</h3>
      <form className="form-campos" onSubmit={submeter}>
        <label className="campo-inteiro opcao"><input name="ligado" type="checkbox" checked={p.enabled} onChange={(e) => setP({ ...p, enabled: e.target.checked })} />Ligar lembretes neste computador</label>
        <div className="niveis campo-inteiro">
          <label>Manhã<input name="manha" type="time" autoComplete="off" value={p.manha} onChange={(e) => setP({ ...p, manha: e.target.value })} /></label>
          <label>Almoço<input name="almoco" type="time" autoComplete="off" value={p.almoco} onChange={(e) => setP({ ...p, almoco: e.target.value })} /></label>
          <label>Noite<input name="noite" type="time" autoComplete="off" value={p.noite} onChange={(e) => setP({ ...p, noite: e.target.value })} /></label>
        </div>
        <label className="campo-inteiro opcao"><input name="peso-ligado" type="checkbox" checked={p.pesoSemana.enabled} onChange={(e) => setP({ ...p, pesoSemana: { ...p.pesoSemana, enabled: e.target.checked } })} />Pesagem semanal</label>
        <label>
          Dia da pesagem
          <select name="peso-dia" value={p.pesoSemana.dia} onChange={(e) => setP({ ...p, pesoSemana: { ...p.pesoSemana, dia: Number(e.target.value) } })}>
            {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
        <label>Hora da pesagem<input name="peso-hora" type="time" autoComplete="off" value={p.pesoSemana.hora} onChange={(e) => setP({ ...p, pesoSemana: { ...p.pesoSemana, hora: e.target.value } })} /></label>
        <label className="campo-inteiro opcao"><input name="treino-ligado" type="checkbox" checked={p.treino.enabled} onChange={(e) => setP({ ...p, treino: { ...p.treino, enabled: e.target.checked } })} />Treino, nos dias com plano</label>
        <label>Hora do treino<input name="treino-hora" type="time" autoComplete="off" value={p.treino.hora} onChange={(e) => setP({ ...p, treino: { ...p.treino, hora: e.target.value } })} /></label>
        {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
        {mensagem ? <p role="status" className="detalhe campo-inteiro">{mensagem}</p> : null}
        <button type="submit" className="secundario campo-inteiro" disabled={aGuardar}>{aGuardar ? 'A guardar…' : 'Guardar lembretes'}</button>
      </form>
    </section>
  )
}
