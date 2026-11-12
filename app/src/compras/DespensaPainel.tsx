import { useState, type FormEvent, type ReactNode } from 'react'
import {
  CATEGORIAS,
  adicionarDespensa,
  definirLojaProduto,
  definirMinimo,
  definirQuantidade,
  definirUnidade,
  UNIDADES,
  estaAAcabar,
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
import { FILTRO_VAZIO, FiltroProdutos, filtroAtivo, passaFiltro } from './FiltroProdutos'

type Props = {
  store: ListaStore
  lista: Lista
  chave: string
  onAviso: (texto: string) => void
  // a alteração mexe na despensa e na lista de compras: Anular repõe as duas
  comDesfazer: (texto: string, alteracao: () => void) => void
  // os preços vivem na página, porque a lista de compras também os mostra
  textoPreco: (nome: string) => string
  formPreco: (nome: string) => ReactNode
  aEditarPreco: string | null
  onEditarPreco: (nome: string | null) => void
  lojas: string[]
  onCarregarFolha: (ficheiro: File) => void
  onDescarregarFolha: () => void
}

const novo = () => ({ id: crypto.randomUUID(), agora: Date.now() })

function lerInteiro(texto: string): number | undefined {
  const t = texto.trim()
  return /^\d+$/.test(t) ? Number(t) : undefined
}

// Só grava ao sair do campo; o que não for um número inteiro volta ao valor anterior
function CampoInteiro({ rotulo, valor, onMudar }: { rotulo: string; valor: number | undefined; onMudar: (n: number | undefined) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  return (
    <input
      className="campo-contagem"
      inputMode="numeric"
      autoComplete="off"
      aria-label={rotulo}
      value={texto ?? (valor === undefined ? '' : String(valor))}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => {
        if (texto === null) return
        const n = lerInteiro(texto)
        if (n !== valor && (n !== undefined || !texto.trim())) onMudar(n)
        setTexto(null)
      }}
    />
  )
}

export function DespensaPainel({ store, lista, chave, onAviso, comDesfazer, textoPreco, formPreco, aEditarPreco, onEditarPreco, lojas, onCarregarFolha, onDescarregarFolha }: Props) {
  const [nome, setNome] = useState('')
  const [qtd, setQtd] = useState('')
  const [minimo, setMinimo] = useState('')
  const [cat, setCat] = useState('auto')
  const [loja, setLoja] = useState('')
  const [unidade, setUnidade] = useState('')
  const [filtro, setFiltro] = useState(FILTRO_VAZIO)
  const itens = lista.despensa ?? []
  const nomes = new Set(itens.map((x) => normalizar(x.name)))
  const conhecidos = produtosConhecidos(lista)
  const lojaDe = (n: string) => conhecidos.find((p) => normalizar(p.name) === normalizar(n))?.store ?? ''
  const filtrando = filtroAtivo(filtro)
  const visiveis = filtrando ? itens.filter((x) => passaFiltro(filtro, x.name, x.cat, lojaDe(x.name))) : itens
  const naoTenho = visiveis.filter((x) => !x.tem)
  const tenho = visiveis.filter((x) => x.tem)
  const contar = (n: number, de: ItemDespensa[]) => (filtrando ? `${n} de ${de.length}` : String(n))
  const sugestoes = conhecidos.filter((p) => !nomes.has(normalizar(p.name))).slice(0, 12)

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    const r = adicionarDespensa(lista, nome, cat, novo(), true, { qtd: lerInteiro(qtd), minimo: lerInteiro(minimo), unidade })
    store.alterar(() => (loja && !r.repetido ? definirLojaProduto(r.lista, nome.trim(), loja) : r.lista))
    onAviso(r.repetido ? `«${r.repetido}» já está na despensa.` : '')
    setNome('')
    setQtd('')
    setMinimo('')
    setCat('auto')
    setLoja('')
    setUnidade('')
  }

  function marcar(x: ItemDespensa, tem: boolean) {
    const texto = tem ? `${x.name} voltou à despensa` : `${x.name} acabou e foi para a lista de compras`
    comDesfazer(texto, () => store.alterar((l) => marcarDespensa(l, x.id, tem, chave, novo())))
  }

  // Só há Anular quando a alteração também mexeu na lista de compras
  function aplicar(x: ItemDespensa, f: (l: Lista) => { lista: Lista; foiParaLista: boolean }) {
    const r = f(lista)
    if (r.foiParaLista) comDesfazer(`${x.name} chegou ao mínimo e foi para a lista de compras`, () => store.alterar(() => r.lista))
    else store.alterar(() => r.lista)
  }

  const linha = (x: ItemDespensa) => (
    <li key={x.id} className="linha-despensa">
      <label className="opcao item-nome">
        <input type="checkbox" checked={x.tem} aria-label={`Tenho ${x.name}`} onChange={(e) => marcar(x, e.target.checked)} />
        {x.name}
      </label>
      <div className="contagem">
        <button type="button" className="sugestao" aria-label={`Menos um de ${x.name}`} disabled={!x.qtd} onClick={() => aplicar(x, (l) => definirQuantidade(l, x.id, (x.qtd ?? 0) - 1, chave, novo()))}>−</button>
        <CampoInteiro key={`q-${x.qtd}`} rotulo={`Quantidade de ${x.name}`} valor={x.qtd} onMudar={(n) => { if (n !== undefined) aplicar(x, (l) => definirQuantidade(l, x.id, n, chave, novo())) }} />
        <select className="unidade-despensa" aria-label={`Unidade de ${x.name}`} value={x.unidade ?? ''} onChange={(e) => store.alterar((l) => definirUnidade(l, x.id, e.target.value))}>
          <option value="">—</option>
          {[...new Set([...UNIDADES, x.unidade].filter(Boolean))].map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <button type="button" className="sugestao" aria-label={`Mais um de ${x.name}`} onClick={() => aplicar(x, (l) => definirQuantidade(l, x.id, (x.qtd ?? 0) + 1, chave, novo()))}>+</button>
        <label className="minimo">Mínimo <CampoInteiro key={`m-${x.minimo}`} rotulo={`Mínimo de ${x.name}`} valor={x.minimo} onMudar={(n) => aplicar(x, (l) => definirMinimo(l, x.id, n, chave, novo()))} /></label>
        <select className="loja-despensa" aria-label={`Loja de ${x.name}`} value={lojaDe(x.name)} onChange={(e) => store.alterar((l) => definirLojaProduto(l, x.name, e.target.value))}>
          <option value="">Loja?</option>
          {[...new Set([...lojas, lojaDe(x.name)].filter(Boolean))].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        {textoPreco(x.name) ? <small className="preco-despensa">{textoPreco(x.name)}</small> : null}
      </div>
      <div className="estado-despensa">
        {estaAAcabar(x) ? <small><strong>A acabar</strong></small> : null}
        {!x.tem || estaAAcabar(x)
          ? estaNaLista(lista, chave, x.name)
            ? <small>Na lista de compras</small>
            : <button type="button" className="sugestao" onClick={() => comDesfazer(`${x.name} foi para a lista de compras`, () => store.alterar((l) => porNaLista(l, x.id, chave, novo())))}>Pôr na lista</button>
          : null}
      </div>
      <button type="button" className="sugestao botao-preco" aria-expanded={aEditarPreco === x.name} aria-label={`Definir preço de ${x.name}`} onClick={() => onEditarPreco(aEditarPreco === x.name ? null : x.name)}>€</button>
      <button type="button" className="remover" aria-label={`Retirar ${x.name} da despensa`} onClick={() => comDesfazer(`Retirado da despensa: ${x.name}`, () => store.alterar((l) => removerDespensa(l, x.id)))}>×</button>
      {aEditarPreco === x.name ? (
        <div className="editar-produto">
          {formPreco(x.name)}
        </div>
      ) : null}
    </li>
  )

  const grupos = (doEstado: ItemDespensa[]) => CATEGORIAS.map((c) => {
    const doGrupo = doEstado.filter((x) => x.cat === c.id)
    return doGrupo.length ? (
      <div key={c.id} className="grupo-lista">
        <h4>{c.nome}</h4>
        <ul className="itens">{doGrupo.map(linha)}</ul>
      </div>
    ) : null
  })

  return (
    <>
    {itens.length ? <FiltroProdutos filtro={filtro} onMudar={setFiltro} lojas={lojas} onde="despensa" /> : null}
    <div className="dia-colunas">
      <main className="dia-principal">
        <section className="cartao">
          <div className="momento-topo"><h3>Tenho ({contar(tenho.length, itens.filter((x) => x.tem))})</h3></div>
          <form className="form-despensa" onSubmit={adicionar}>
            <input name="despensa" autoComplete="off" aria-label="Produto da despensa" placeholder="O que tens em casa…" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input name="qtd-despensa" inputMode="numeric" autoComplete="off" aria-label="Quantidade em casa" placeholder="Qtd." value={qtd} onChange={(e) => setQtd(e.target.value)} />
            <select name="unidade-despensa" aria-label="Unidade" value={unidade} onChange={(e) => setUnidade(e.target.value)}>
              <option value="">Unidade</option>
              {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            <input name="minimo-despensa" inputMode="numeric" autoComplete="off" aria-label="Mínimo" placeholder="Mínimo" value={minimo} onChange={(e) => setMinimo(e.target.value)} />
            <select name="categoria-despensa" aria-label="Categoria do produto" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="auto">Automático</option>
              {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <select name="loja-despensa" aria-label="Loja onde se compra" value={loja} onChange={(e) => setLoja(e.target.value)}>
              <option value="">Loja?</option>
              {lojas.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <button type="submit" className="secundario">Adicionar</button>
          </form>
          <p className="detalhe">Quando a quantidade baixa até ao mínimo, o produto vai sozinho para a lista de compras deste mês. Sem mínimo, vai quando chega a zero. Comprar na lista soma à quantidade. A loja de cada produto escolhe-se na própria linha; o link e o preço ficam no botão €, e a lista de compras lê-os daqui.</p>
          <div className="sugestoes acoes-lista">
            <label className="botao-secundario">
              Carregar de Excel
              <input type="file" accept=".xlsx,.csv" className="so-leitor" onChange={(e) => { const f = e.target.files?.[0]; if (f) onCarregarFolha(f); e.target.value = '' }} />
            </label>
            <button type="button" className="sugestao" onClick={onDescarregarFolha}>Descarregar folha modelo</button>
          </div>
          {sugestoes.length ? (
            <div className="sugestoes" role="group" aria-label="Produtos já comprados">
              {sugestoes.map((p) => (
                <button type="button" className="sugestao" key={p.name} aria-label={`Tenho em casa ${p.name}`} onClick={() => store.alterar((l) => adicionarDespensa(l, p.name, 'auto', novo()).lista)}>+ {p.name}</button>
              ))}
            </div>
          ) : null}
          {tenho.length ? grupos(tenho) : filtrando ? <p className="vazio lista-vazia">Nada encontrado com este filtro.</p> : <p className="vazio lista-vazia">Ainda não há nada marcado como “tenho”. Adiciona um produto, ou marca-o como comprado na lista de compras.</p>}
        </section>
      </main>
      <aside className="dia-lateral coluna-larga" aria-label="O que falta em casa">
        <section className="cartao">
          <div className="momento-topo"><h3>Não tenho ({contar(naoTenho.length, itens.filter((x) => !x.tem))})</h3></div>
          {naoTenho.length ? grupos(naoTenho) : filtrando ? <p className="vazio lista-vazia">Nada encontrado com este filtro.</p> : <p className="vazio lista-vazia">Não falta nada.</p>}
        </section>
      </aside>
    </div>
    </>
  )
}
