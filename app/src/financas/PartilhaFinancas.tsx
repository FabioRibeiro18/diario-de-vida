import { useEffect, useState, type FormEvent } from 'react'
import type { EstadoFinancas } from './movimentos'
import type { EstadoPartilhaFinancas, SincroFinancas } from './sincroFinancas'

type Props = {
  sincro: SincroFinancas
  estado: EstadoFinancas
  onJuntado: (e: EstadoFinancas) => void
  copiar?: (texto: string) => Promise<void>
}

export function PartilhaFinancas({ sincro, estado, onJuntado, copiar }: Props) {
  const [situacao, setSituacao] = useState<EstadoPartilhaFinancas | null>(null)
  const [escrito, setEscrito] = useState('')
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    let ativo = true
    sincro.estado().then((s) => { if (ativo) setSituacao(s) }).catch(() => { if (ativo) setErro('Não foi possível ver a partilha. Verifica a internet.') })
    return () => { ativo = false }
  }, [sincro])

  async function fazer(acao: () => Promise<void>) {
    setOcupado(true)
    setErro('')
    setAviso('')
    try {
      await acao()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir.')
    } finally {
      setOcupado(false)
    }
  }

  const ativar = () => fazer(async () => {
    const r = await sincro.ativar(estado)
    onJuntado(r.estado)
    setCodigo(r.chave)
    setSituacao('ativa')
    setAviso('Finanças partilhadas. Dá este código à outra pessoa e guarda-o num sítio seguro.')
  })

  function entrar(e: FormEvent) {
    e.preventDefault()
    void fazer(async () => {
      onJuntado(await sincro.entrar(escrito, estado))
      setEscrito('')
      setSituacao('ativa')
      setAviso('Finanças partilhadas neste computador.')
    })
  }

  return (
    <section className="cartao bloco-financas">
      <h3>Partilhar as Finanças</h3>
      <p className="detalhe">Extratos, objetivos e investimentos ficam iguais nas duas contas. Seguem cifrados com um código que só vocês têm: nem a base de dados os consegue ler. Se ambos perderem o código, o que está partilhado não pode ser recuperado.</p>
      {situacao === 'semCasa' ? <p className="vazio">Primeiro, liguem as duas contas em Casa → Partilha.</p> : null}
      {situacao === 'porAtivar' ? <button type="button" className="secundario" disabled={ocupado} onClick={() => void ativar()}>Partilhar as Finanças e criar o código</button> : null}
      {situacao === 'precisaCodigo' ? (
        <form className="form-lista-curta" onSubmit={entrar}>
          <input name="codigo-financas" autoComplete="off" aria-label="Código das Finanças" placeholder="Código das Finanças" value={escrito} onChange={(e) => setEscrito(e.target.value)} />
          <button type="submit" className="secundario" disabled={ocupado}>Abrir</button>
        </form>
      ) : null}
      {situacao === 'ativa' ? (
        <>
          <p role="status"><strong>Partilhadas neste computador.</strong></p>
          {codigo ? (
            <div className="form-lista-curta">
              <strong className="codigo-financas">{codigo}</strong>
              {copiar ? <button type="button" className="secundario" onClick={() => void copiar(codigo).then(() => setAviso('Código copiado.')).catch(() => setErro('Não foi possível copiar.'))}>Copiar</button> : null}
            </div>
          ) : <button type="button" className="sugestao" onClick={() => void fazer(async () => setCodigo((await sincro.chave()) ?? ''))}>Mostrar o código</button>}
        </>
      ) : null}
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      {aviso ? <p role="status" className="detalhe">{aviso}</p> : null}
    </section>
  )
}
