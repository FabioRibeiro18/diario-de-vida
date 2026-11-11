import { useState, type FormEvent } from 'react'
import { adicionarEvitar, nomesEvitar, removerEvitar } from './ementa'
import type { Lista, ListaStore } from './lista'

type Props = {
  store: ListaStore
  lista: Lista
  comDesfazer: (texto: string, alteracao: () => void) => void
}

export function EvitarPainel({ store, lista, comDesfazer }: Props) {
  const [texto, setTexto] = useState('')
  const nomes = nomesEvitar(lista)

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!texto.trim()) return
    store.alterar((l) => adicionarEvitar(l, texto))
    setTexto('')
  }

  return (
    <section className="cartao" aria-label="Ingredientes de que não gostamos">
      <h3>Não gostamos</h3>
      <p className="detalhe">
        Estes ingredientes não aparecem nas sugestões da Ementa, não vão para a lista de compras pela Ementa e a IA não os propõe.
        As receitas que os têm ficam assinaladas. Com a Casa partilhada, a lista é a mesma nos dois computadores.
      </p>
      <form className="form-lista-curta" onSubmit={adicionar}>
        <input
          name="evitar"
          autoComplete="off"
          aria-label="Ingrediente a evitar"
          placeholder="Ex.: coentros, fígado, beterraba"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <button type="submit">Adicionar</button>
      </form>
      {nomes.length ? (
        <ul className="lista-evitar">
          {nomes.map((n) => (
            <li key={n}>
              <span>{n}</span>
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
