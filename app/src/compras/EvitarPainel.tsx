import { useState, type FormEvent } from 'react'
import { adicionarEvitar, definirQuemEvitar, removerEvitar } from './ementa'
import { QUEM_NAO_GOSTA, type Lista, type ListaStore, type QuemNaoGosta } from './lista'

type Props = {
  store: ListaStore
  lista: Lista
  comDesfazer: (texto: string, alteracao: () => void) => void
}

export function EvitarPainel({ store, lista, comDesfazer }: Props) {
  const [texto, setTexto] = useState('')
  const [quem, setQuem] = useState('')
  const itens = lista.evitar ?? []
  const lerQuem = (v: string) => (QUEM_NAO_GOSTA.includes(v as QuemNaoGosta) ? (v as QuemNaoGosta) : undefined)

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!texto.trim()) return
    store.alterar((l) => adicionarEvitar(l, texto, lerQuem(quem)))
    setTexto('')
  }

  return (
    <section className="cartao" aria-label="Ingredientes de que não gostamos">
      <h3>Não gostamos</h3>
      <p className="detalhe">
        Estes ingredientes não aparecem nas sugestões da Ementa, não vão para a lista de compras pela Ementa e a IA não os propõe.
        As receitas que os têm ficam assinaladas. Com a Casa partilhada, a lista é a mesma nos dois computadores.
      </p>
      <form className="form-lista-curta com-quem" onSubmit={adicionar}>
        <input
          name="evitar"
          autoComplete="off"
          aria-label="Ingrediente a evitar"
          placeholder="Ex.: coentros, fígado, beterraba"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <select aria-label="Quem não gosta" value={quem} onChange={(e) => setQuem(e.target.value)}>
          <option value="">Os dois</option>
          {QUEM_NAO_GOSTA.map((q) => <option key={q} value={q}>{q}</option>)}
        </select>
        <button type="submit">Adicionar</button>
      </form>
      {itens.length ? (
        <ul className="lista-evitar">
          {itens.map(({ nome: n, quem: q }) => (
            <li key={n}>
              <span>{n}</span>
              <select
                className="evitar-quem"
                aria-label={`Quem não gosta de ${n}`}
                value={q ?? ''}
                onChange={(e) => store.alterar((l) => definirQuemEvitar(l, n, lerQuem(e.target.value)))}
              >
                <option value="">os dois</option>
                {QUEM_NAO_GOSTA.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              <button
                type="button"
                className="secundario quadrado"
                aria-label={`Tirar ${n}`}
                onClick={() => comDesfazer(`«${n}» tirado`, () => store.alterar((l) => removerEvitar(l, n)))}
              >×</button>
            </li>
          ))}
        </ul>
      ) : <p className="vazio">Ainda não há nada nesta lista.</p>}
    </section>
  )
}
