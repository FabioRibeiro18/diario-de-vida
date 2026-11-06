import { useState, type FormEvent } from 'react'
import {
  adicionarLoja,
  lojasAtivas,
  normalizar,
  produtosConhecidos,
  removerLoja,
  renomearLoja,
  type Lista,
  type ListaStore,
  type Loja,
} from './lista'

type Props = {
  store: ListaStore
  lista: Lista
  onAviso: (texto: string) => void
  // repõe a lista inteira: remover uma loja também a retira dos produtos
  comAnular: (texto: string, alteracao: () => void) => void
}

const novo = () => ({ id: crypto.randomUUID(), agora: Date.now() })

function NomeLoja({ loja, onMudar }: { loja: Loja; onMudar: (nome: string) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  return (
    <input
      autoComplete="off"
      aria-label={`Nome da loja ${loja.nome}`}
      value={texto ?? loja.nome}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => {
        if (texto !== null && texto.trim() && texto.trim() !== loja.nome) onMudar(texto)
        setTexto(null)
      }}
    />
  )
}

export function LojasPainel({ store, lista, onAviso, comAnular }: Props) {
  const [nome, setNome] = useState('')
  const lojas = lojasAtivas(lista)
  const conhecidos = produtosConhecidos(lista)
  const contar = (l: Loja) => conhecidos.filter((p) => normalizar(p.store) === normalizar(l.nome)).length
  const nomes = new Set(lojas.map((l) => normalizar(l.nome)))
  const porConfigurar = [...new Set(conhecidos.map((p) => p.store.trim()).filter((s) => s && !nomes.has(normalizar(s))))]

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    const r = adicionarLoja(lista, nome, novo())
    store.alterar(() => r.lista)
    onAviso(r.repetida ? `«${r.repetida}» já existe.` : '')
    setNome('')
  }

  return (
    <div className="dia-colunas">
      <main className="dia-principal">
        <section className="cartao">
          <div className="momento-topo"><h3>Lojas ({lojas.length})</h3></div>
          <form className="form-lista-curta" onSubmit={adicionar}>
            <input name="nova-loja" autoComplete="off" aria-label="Nova loja" placeholder="Nome da loja…" value={nome} onChange={(e) => setNome(e.target.value)} />
            <button type="submit" className="secundario">Adicionar</button>
          </form>
          <p className="detalhe">Estas lojas aparecem ao escolher a loja de um produto e ao registar uma compra. Mudar o nome atualiza os produtos. Remover uma loja retira-a dos produtos, mas as compras já registadas mantêm o nome.</p>
          {porConfigurar.length ? (
            <div className="sugestoes" role="group" aria-label="Lojas usadas nos produtos">
              {porConfigurar.map((s) => <button type="button" className="sugestao" key={s} aria-label={`Adicionar loja ${s}`} onClick={() => store.alterar((l) => adicionarLoja(l, s, novo()).lista)}>+ {s}</button>)}
            </div>
          ) : null}
          {lojas.length ? (
            <ul className="itens lista-lojas">
              {lojas.map((l) => (
                <li key={l.id}>
                  <NomeLoja key={l.nome} loja={l} onMudar={(n) => {
                    const r = renomearLoja(lista, l.id, n)
                    store.alterar(() => r.lista)
                    onAviso(r.repetida ? `Já existe uma loja chamada «${r.repetida}».` : '')
                  }} />
                  <small>{contar(l) === 1 ? '1 produto' : `${contar(l)} produtos`}</small>
                  <button type="button" className="remover" aria-label={`Remover loja ${l.nome}`} onClick={() => comAnular(`Loja removida: ${l.nome}`, () => store.alterar((x) => removerLoja(x, l.id)))}>×</button>
                </li>
              ))}
            </ul>
          ) : <p className="vazio lista-vazia">Ainda não há lojas.</p>}
        </section>
      </main>
    </div>
  )
}
