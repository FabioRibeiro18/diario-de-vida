import { useEffect, useState } from 'react'

type Props = {
  ler: () => Promise<boolean>
  definir: (ativo: boolean) => Promise<void>
}

export function ArranqueCard({ ler, definir }: Props) {
  const [ativo, setAtivo] = useState<boolean | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let vivo = true
    ler().then((v) => {
      if (vivo) setAtivo(v)
    }).catch(() => {
      if (vivo) setErro('Não foi possível ver esta definição.')
    })
    return () => {
      vivo = false
    }
  }, [ler])

  async function mudar(novo: boolean) {
    setErro('')
    try {
      await definir(novo)
      setAtivo(novo)
    } catch {
      setErro('Não foi possível alterar esta definição. Nada mudou.')
    }
  }

  return (
    <section className="cartao">
      <h3>Arranque</h3>
      <label className="opcao">
        <input type="checkbox" disabled={ativo === null} checked={ativo === true} onChange={(e) => void mudar(e.target.checked)} />
        Abrir com o Windows, junto ao relógio
      </label>
      <p className="detalhe">Assim os lembretes funcionam mesmo sem abrires a app, e Ctrl+Alt+D abre o registo rápido em qualquer programa.</p>
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
    </section>
  )
}
