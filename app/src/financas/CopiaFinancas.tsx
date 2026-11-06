import { useState, type FormEvent } from 'react'
import { PASSE_MINIMA, cifrarCopia, decifrarCopia } from './cifraCopia'
import type { EstadoFinancas } from './movimentos'

type Props = {
  estado: EstadoFinancas
  hoje: string
  onRepor: (e: EstadoFinancas) => void
  guardarFicheiro: (nome: string, conteudo: string, tipo: string) => void
}

export function CopiaFinancas({ estado, hoje, onRepor, guardarFicheiro }: Props) {
  const [passe, setPasse] = useState('')
  const [repetir, setRepetir] = useState('')
  const [passeAbrir, setPasseAbrir] = useState('')
  const [ficheiro, setFicheiro] = useState<File | null>(null)
  const [antes, setAntes] = useState<EstadoFinancas | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  async function criar(e: FormEvent) {
    e.preventDefault()
    setAntes(null)
    setAviso('')
    if (passe.length < PASSE_MINIMA) { setErro(`A palavra-passe tem de ter pelo menos ${PASSE_MINIMA} caracteres.`); return }
    if (passe !== repetir) { setErro('As palavras-passe não são iguais.'); return }
    setErro('')
    setOcupado(true)
    try {
      guardarFicheiro(`financas-${hoje}.copia`, await cifrarCopia(estado, passe), 'application/octet-stream')
      setPasse('')
      setRepetir('')
      setAviso('Cópia criada. Guarda-a fora deste computador e não percas a palavra-passe: sem ela, a cópia não abre.')
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível criar a cópia.')
    } finally {
      setOcupado(false)
    }
  }

  async function abrir(e: FormEvent) {
    e.preventDefault()
    setAviso('')
    if (!ficheiro) { setErro('Escolhe primeiro o ficheiro da cópia.'); return }
    setErro('')
    setOcupado(true)
    try {
      const reposto = await decifrarCopia(await ficheiro.text(), passeAbrir)
      setAntes(estado)
      onRepor(reposto)
      setPasseAbrir('')
      setFicheiro(null)
      setAviso(`Cópia reposta: ${reposto.movimentos.length} movimentos.`)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível abrir a cópia.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section className="cartao bloco-financas">
      <h3>Cópia de segurança</h3>
      <p className="detalhe">Os dados das Finanças só abrem neste computador. Uma cópia com palavra-passe abre em qualquer computador com esta app, e serve também para mostrar as Finanças noutra conta. A palavra-passe não fica guardada em lado nenhum.</p>
      <form className="form-campos" onSubmit={(e) => void criar(e)}>
        <label>Palavra-passe da cópia<input name="passe-copia" type="password" autoComplete="new-password" value={passe} onChange={(e) => setPasse(e.target.value)} /></label>
        <label>Repetir<input name="passe-copia-2" type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} /></label>
        <button type="submit" className="secundario campo-inteiro" disabled={ocupado}>{ocupado ? 'A trabalhar…' : 'Criar cópia'}</button>
      </form>
      <form className="form-campos" onSubmit={(e) => void abrir(e)}>
        <label>Ficheiro da cópia<input name="ficheiro-copia" type="file" accept=".copia" onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)} /></label>
        <label>Palavra-passe<input name="passe-abrir" type="password" autoComplete="off" value={passeAbrir} onChange={(e) => setPasseAbrir(e.target.value)} /></label>
        <button type="submit" className="secundario campo-inteiro" disabled={ocupado}>Repor esta cópia</button>
      </form>
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      {aviso ? <p role="status" className="detalhe">{aviso}</p> : null}
      {antes ? <button type="button" className="secundario" onClick={() => { onRepor(antes); setAntes(null); setAviso('Reposição anulada.') }}>Anular reposição</button> : null}
    </section>
  )
}
