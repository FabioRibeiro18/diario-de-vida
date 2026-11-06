import { useState, type FormEvent } from 'react'
import {
  CATEGORIAS,
  adicionarDespensa,
  estaNaLista,
  marcarDespensa,
  normalizar,
  porNaLista,
  produtosConhecidos,
  removerDespensa,
  type ItemDespensa,
  type Lista,
  type ListaStore,
} from './lista'

type Props = {
  store: ListaStore
  lista: Lista
  chave: string
  onAviso: (texto: string) => void
  // a alteração mexe na despensa e na lista de compras: Anular repõe as duas
  comDesfazer: (texto: string, alteracao: () => void) => void
}

const novo = () => ({ id: crypto.randomUUID(), agora: Date.now() })

export function DespensaPainel({ store, lista, chave, onAviso, comDesfazer }: Props) {
  const [nome, setNome] = useState('')
  const [cat, setCat] = useState('auto')
  const itens = lista.despensa ?? []
  const naoTenho = itens.filter((x) => !x.tem)
  const tenho = itens.filter((x) => x.tem)
  const nomes = new Set(itens.map((x) => normalizar(x.name)))
  const sugestoes = produtosConhecidos(lista).filter((p) => !nomes.has(normalizar(p.name))).slice(0, 12)

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    const r = adicionarDespensa(lista, nome, cat, novo())
    store.alterar(() => r.lista)
    onAviso(r.repetido ? `«${r.repetido}» já está na despensa.` : '')
    setNome('')
    setCat('auto')
  }

  function marcar(x: ItemDespensa, tem: boolean) {
    const texto = tem ? `${x.name} voltou à despensa` : `${x.name} acabou e foi para a lista de compras`
    comDesfazer(texto, () => store.alterar((l) => marcarDespensa(l, x.id, tem, chave, novo())))
  }

  const linha = (x: ItemDespensa) => (
    <li key={x.id}>
      <label className="opcao item-nome">
        <input type="checkbox" checked={x.tem} aria-label={`Tenho ${x.name}`} onChange={(e) => marcar(x, e.target.checked)} />
        {x.name}
      </label>
      {x.tem ? null : estaNaLista(lista, chave, x.name)
        ? <small>Na lista de compras</small>
        : <button type="button" className="sugestao" onClick={() => comDesfazer(`${x.name} foi para a lista de compras`, () => store.alterar((l) => porNaLista(l, x.id, chave, novo())))}>Pôr na lista</button>}
      <button type="button" className="remover" aria-label={`Retirar ${x.name} da despensa`} onClick={() => comDesfazer(`Retirado da despensa: ${x.name}`, () => store.alterar((l) => removerDespensa(l, x.id)))}>×</button>
    </li>
  )

  const grupos = (lista2: ItemDespensa[]) => CATEGORIAS.map((c) => {
    const doGrupo = lista2.filter((x) => x.cat === c.id)
    return doGrupo.length ? (
      <div key={c.id} className="grupo-lista">
        <h4>{c.nome}</h4>
        <ul className="itens">{doGrupo.map(linha)}</ul>
      </div>
    ) : null
  })

  return (
    <div className="dia-colunas">
      <main className="dia-principal">
        <section className="cartao">
          <div className="momento-topo"><h3>Tenho ({tenho.length})</h3></div>
          <form className="form-lista-curta form-despensa" onSubmit={adicionar}>
            <input name="despensa" autoComplete="off" aria-label="Produto da despensa" placeholder="O que tens em casa…" value={nome} onChange={(e) => setNome(e.target.value)} />
            <select name="categoria-despensa" aria-label="Categoria do produto" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="auto">Automático</option>
              {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <button type="submit" className="secundario">Adicionar</button>
          </form>
          {sugestoes.length ? (
            <div className="sugestoes" role="group" aria-label="Produtos já comprados">
              {sugestoes.map((p) => (
                <button type="button" className="sugestao" key={p.name} aria-label={`Tenho em casa ${p.name}`} onClick={() => store.alterar((l) => adicionarDespensa(l, p.name, 'auto', novo()).lista)}>+ {p.name}</button>
              ))}
            </div>
          ) : null}
          {tenho.length ? grupos(tenho) : <p className="vazio lista-vazia">Ainda não há nada marcado como “tenho”. Adiciona um produto, ou marca-o como comprado na lista de compras.</p>}
        </section>
      </main>
      <aside className="dia-lateral coluna-larga" aria-label="O que falta em casa">
        <section className="cartao">
          <div className="momento-topo"><h3>Não tenho ({naoTenho.length})</h3></div>
          <p className="detalhe">Desmarca um produto quando acabar e ele vai para a lista de compras deste mês. Quando o marcares como comprado, volta para aqui.</p>
          {naoTenho.length ? grupos(naoTenho) : <p className="vazio lista-vazia">Não falta nada.</p>}
        </section>
      </aside>
    </div>
  )
}
