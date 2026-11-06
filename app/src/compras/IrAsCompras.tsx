import { useState, type FormEvent } from 'react'
import { formatarEuros, lerValor, type ItemLista, type Loja } from './lista'

type Props = {
  itens: ItemLista[]
  lojas: Loja[]
  textoPreco: (nome: string) => string
  precoDe: (nome: string) => number | null | undefined
  onMarcar: (id: string) => void
  onConcluir: (centimos: number, lojaId: string) => void
  onSair: () => void
}

const SEM_LOJA = 'Sem loja'
const lojaDe = (x: ItemLista) => x.store?.trim() || SEM_LOJA

export function IrAsCompras({ itens, lojas, textoPreco, precoDe, onMarcar, onConcluir, onSair }: Props) {
  const [filtro, setFiltro] = useState<string | null>(null)
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  const nomesLojas = [...new Set(itens.map(lojaDe))].sort((a, b) => (a === SEM_LOJA ? 1 : b === SEM_LOJA ? -1 : a.localeCompare(b)))
  const visiveis = itens.filter((x) => !filtro || lojaDe(x) === filtro)
  const falta = visiveis.filter((x) => !x.done)
  const noCarrinho = visiveis.filter((x) => x.done)
  const estimativa = noCarrinho.reduce((s, x) => s + (precoDe(x.name) ?? 0), 0)

  function concluir(e: FormEvent) {
    e.preventDefault()
    const c = lerValor(valor)
    if (c === null) {
      setErro('Escreve o total do talão, por exemplo 42,30.')
      return
    }
    onConcluir(c, lojas.find((l) => l.nome === filtro)?.id ?? 'normal')
  }

  const linha = (x: ItemLista) => (
    <li key={x.id}>
      <label className={`opcao item-nome linha-compras${x.done ? ' riscado' : ''}`}>
        <input type="checkbox" checked={x.done} onChange={() => onMarcar(x.id)} />
        {x.qty ? <span className="quantidade">{/^\d+$/.test(x.qty) ? `${x.qty} ×` : x.qty}</span> : null}
        {x.name}
      </label>
      <small>{textoPreco(x.name)}</small>
    </li>
  )

  return (
    <div className="ir-as-compras">
      <div className="momento-topo">
        <h3>Ir às compras</h3>
        <button type="button" className="secundario" onClick={onSair}>Sair</button>
      </div>
      {nomesLojas.length > 1 ? (
        <div className="navegacao" role="group" aria-label="Loja">
          <button type="button" className="separador" aria-pressed={!filtro} onClick={() => setFiltro(null)}>Todas</button>
          {nomesLojas.map((l) => <button type="button" className="separador" key={l} aria-pressed={filtro === l} onClick={() => setFiltro(l)}>{l}</button>)}
        </div>
      ) : null}
      <section className="cartao">
        <h4>Falta ({falta.length})</h4>
        {falta.length ? (filtro ? <ul className="itens">{falta.map(linha)}</ul> : nomesLojas.map((l) => {
          const daLoja = falta.filter((x) => lojaDe(x) === l)
          return daLoja.length ? <div className="grupo-lista" key={l}><h4>{l}</h4><ul className="itens">{daLoja.map(linha)}</ul></div> : null
        })) : <p className="vazio lista-vazia">Já tens tudo.</p>}
      </section>
      {noCarrinho.length ? (
        <section className="cartao">
          <div className="momento-topo">
            <h4>No carrinho ({noCarrinho.length})</h4>
            {estimativa > 0 ? <small>Total aproximado {formatarEuros(estimativa)}</small> : null}
          </div>
          <ul className="itens">{noCarrinho.map(linha)}</ul>
          <form className="form-lista-curta" onSubmit={concluir}>
            <input name="total-talao" inputMode="decimal" autoComplete="off" aria-label="Total do talão" placeholder="Total do talão (€)" value={valor} onChange={(e) => setValor(e.target.value)} />
            <button type="submit" className="secundario">Concluir compra</button>
          </form>
          {erro ? <p role="alert" className="erro">{erro}</p> : null}
        </section>
      ) : null}
    </div>
  )
}
