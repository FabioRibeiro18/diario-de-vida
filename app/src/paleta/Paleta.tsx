import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { pesquisar, type Destino, type ItemPaleta } from './pesquisa'

type Props = {
  seccoes: { nome: string; destino: Destino }[]
  // o que vem da conta ou do cofre pode demorar: as secções aparecem logo
  recolher: () => Promise<ItemPaleta[]>
  onEscolher: (d: Destino) => void
  onFechar: () => void
}

export function Paleta({ seccoes, recolher, onEscolher, onFechar }: Props) {
  const [termo, setTermo] = useState('')
  const [dados, setDados] = useState<ItemPaleta[]>([])
  const [aCarregar, setACarregar] = useState(true)
  const [ativo, setAtivo] = useState(0)
  const campo = useRef<HTMLInputElement>(null)
  const idLista = useId()

  useEffect(() => {
    campo.current?.focus()
    const pedido = { vivo: true }
    recolher().then((d) => {
      if (pedido.vivo) setDados(d)
    }).catch(() => {
      // sem estes dados, as secções continuam a funcionar
    }).finally(() => {
      if (pedido.vivo) setACarregar(false)
    })
    return () => {
      pedido.vivo = false
    }
  }, [recolher])

  const itensSeccoes: ItemPaleta[] = seccoes.map((s) => ({ id: `sec-${s.nome}`, titulo: s.nome, grupo: 'Secções', destino: s.destino }))
  const resultados = termo.trim() ? pesquisar(termo, [...itensSeccoes, ...dados]) : itensSeccoes

  function tecla(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      onFechar()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setAtivo((a) => Math.min(a + 1, resultados.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setAtivo((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter' && resultados[ativo]) {
      e.preventDefault()
      onEscolher(resultados[ativo].destino)
    }
  }

  return (
    <div className="paleta-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="paleta" role="dialog" aria-modal="true" aria-label="Procurar na app">
        <input
          ref={campo}
          name="procurar"
          autoComplete="off"
          role="combobox"
          aria-expanded="true"
          aria-controls={idLista}
          aria-activedescendant={resultados[ativo] ? `${idLista}-${ativo}` : undefined}
          aria-label="Procurar"
          placeholder="Procurar secções, refeições, compras, eventos, gastos…"
          value={termo}
          onChange={(e) => { setTermo(e.target.value); setAtivo(0) }}
          onKeyDown={tecla}
        />
        <ul id={idLista} role="listbox" aria-label="Resultados" className="paleta-lista">
          {resultados.map((r, i) => (
            <li key={r.id} id={`${idLista}-${i}`} role="option" aria-selected={i === ativo} className="paleta-item" onMouseEnter={() => setAtivo(i)} onClick={() => onEscolher(r.destino)}>
              <span className="item-nome">{r.titulo}{r.detalhe ? <small>{r.detalhe}</small> : null}</span>
              <small className="paleta-grupo">{r.grupo}</small>
            </li>
          ))}
        </ul>
        {termo.trim() && !resultados.length ? <p className="vazio">{aCarregar ? 'A procurar…' : 'Não encontrei nada.'}</p> : null}
      </div>
    </div>
  )
}
