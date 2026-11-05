import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { formatarData } from '../dados/resumoDia'
import {
  CATEGORIAS,
  LOJAS,
  adicionarItem,
  alternarItem,
  formatarEuros,
  lerValor,
  limparComprados,
  mesDe,
  registarCompra,
  removerCompra,
  removerItem,
  repor,
  textoDaLista,
  trazerDoMesAnterior,
  type ListaStore,
  type Mes,
} from './lista'

const FORMATO = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })

type Props = { store: ListaStore; hoje: string; copiar: (texto: string) => Promise<void> }
type Desfazer = { texto: string; chave: string; mes: Mes }

function novo() {
  return { id: crypto.randomUUID(), agora: Date.now() }
}

function chaveDe(ano: number, mes: number) {
  return `${ano}-${String(mes + 1).padStart(2, '0')}`
}

function FormCompra({ chave, hoje, temComprados, onRegistar }: {
  chave: string
  hoje: string
  temComprados: boolean
  onRegistar: (d: { date: string; amount: number; store: string; note: string; removerComprados: boolean }) => void
}) {
  const [valor, setValor] = useState('')
  const [data, setData] = useState(hoje.startsWith(chave) ? hoje : `${chave}-01`)
  const [loja, setLoja] = useState(LOJAS[0].id)
  const [nota, setNota] = useState('')
  const [remover, setRemover] = useState(true)
  const [erro, setErro] = useState('')

  function submeter(e: FormEvent) {
    e.preventDefault()
    const amount = lerValor(valor)
    if (amount === null) {
      setErro('Escreve o valor gasto, por exemplo 12,50.')
      return
    }
    if (!data.startsWith(chave)) {
      setErro('A data tem de ser neste mês.')
      return
    }
    setErro('')
    onRegistar({ date: data, amount, store: loja, note: nota, removerComprados: remover && temComprados })
    setValor('')
    setNota('')
  }

  return (
    <form className="form-campos" onSubmit={submeter}>
      <label>Valor (€)<input name="valor" inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
      <label>Data<input name="data" type="date" autoComplete="off" value={data} onChange={(e) => setData(e.target.value)} /></label>
      <label>
        Loja
        <select name="loja" value={loja} onChange={(e) => setLoja(e.target.value)}>
          {LOJAS.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </select>
      </label>
      <label>Nota<input name="nota" autoComplete="off" value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      {temComprados ? (
        <label className="campo-inteiro opcao">
          <input name="remover" type="checkbox" checked={remover} onChange={(e) => setRemover(e.target.checked)} />
          Retirar da lista o que já está marcado como comprado
        </label>
      ) : null}
      {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
      <button type="submit" className="secundario campo-inteiro">Registar compra</button>
    </form>
  )
}

export function ComprasPage({ store, hoje, copiar }: Props) {
  useSyncExternalStore(store.subscrever, store.versao)
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)))
  const [mesN, setMesN] = useState(Number(hoje.slice(5, 7)) - 1)
  const [nome, setNome] = useState('')
  const [qty, setQty] = useState('')
  const [cat, setCat] = useState('auto')
  const [aviso, setAviso] = useState('')
  const [desfazer, setDesfazer] = useState<Desfazer | null>(null)
  const campoNome = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void store.carregar()
    const voltou = () => void store.carregar()
    window.addEventListener('online', voltou)
    return () => window.removeEventListener('online', voltou)
  }, [store])

  const chave = chaveDe(ano, mesN)
  const lista = store.obter()
  const mes = mesDe(lista, chave)
  const titulo = FORMATO.format(new Date(ano, mesN, 1))
  const pendentes = mes.items.filter((x) => !x.done)
  const comprados = mes.items.filter((x) => x.done)
  const total = mes.buys.reduce((s, b) => s + b.amount, 0)
  const anteriorD = new Date(ano, mesN - 1, 1)
  const anterior = chaveDe(anteriorD.getFullYear(), anteriorD.getMonth())

  function mudarMes(delta: number) {
    const d = new Date(ano, mesN + delta, 1)
    setAno(d.getFullYear())
    setMesN(d.getMonth())
    setDesfazer(null)
    setAviso('')
  }

  function comDesfazer(texto: string, alteracao: () => void) {
    setDesfazer({ texto, chave, mes })
    setAviso('')
    alteracao()
  }

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) {
      campoNome.current?.focus()
      return
    }
    const r = adicionarItem(lista, chave, nome, qty, cat, novo())
    store.alterar(() => r.lista)
    setAviso(r.repetido ? `«${r.repetido}» já está na lista.` : '')
    setDesfazer(null)
    setNome('')
    setQty('')
    setCat('auto')
    campoNome.current?.focus()
  }

  function trazer() {
    const r = trazerDoMesAnterior(lista, chave, anterior, () => novo().id, novo().agora)
    if (!r.trazidos) {
      setDesfazer(null)
      setAviso('Não há nada por comprar no mês anterior.')
      return
    }
    comDesfazer(r.trazidos === 1 ? '1 item trazido do mês anterior' : `${r.trazidos} itens trazidos do mês anterior`, () => store.alterar(() => r.lista))
  }

  async function copiarLista() {
    setDesfazer(null)
    const texto = textoDaLista(mes, titulo)
    if (!texto) {
      setAviso('Não há nada por comprar para copiar.')
      return
    }
    try {
      await copiar(texto)
      setAviso('Lista copiada. Podes colá-la numa mensagem.')
    } catch {
      setAviso('Não foi possível copiar. Tenta de novo.')
    }
  }

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Lista de compras</h2>
        <div className="dia-nav">
          <button type="button" className="secundario" aria-label="Mês anterior" onClick={() => mudarMes(-1)}>‹</button>
          <strong className="relatorio-mes">{titulo}</strong>
          <button type="button" className="secundario" aria-label="Mês seguinte" onClick={() => mudarMes(1)}>›</button>
        </div>
        <span role="status" className="estado">{store.estado() === 'porEnviar' ? '📴 Guardada neste computador. Envio quando houver ligação' : store.estado() === 'aGuardar' ? '⟳ A guardar…' : '☁ Guardada na conta'}</span>
      </div>

      <div aria-live="polite" className="refeicoes-aviso">
        {desfazer ? (
          <>
            <span>{desfazer.texto}</span>
            <button
              type="button"
              className="secundario"
              onClick={() => {
                store.alterar((l) => repor(l, desfazer.chave, desfazer.mes))
                setDesfazer(null)
              }}
            >Anular</button>
          </>
        ) : aviso ? <span>{aviso}</span> : null}
      </div>

      <div className="dia-colunas">
        <main className="dia-principal">
        <section className="cartao">
          <h3>Por comprar ({pendentes.length})</h3>
          <form className="form-lista" onSubmit={adicionar}>
            <input ref={campoNome} name="item" autoComplete="off" aria-label="Item" placeholder="O que falta comprar…" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input name="quantidade" autoComplete="off" aria-label="Quantidade" placeholder="Qtd." value={qty} onChange={(e) => setQty(e.target.value)} />
            <select name="categoria" aria-label="Categoria" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="auto">Automático</option>
              {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <button type="submit" className="secundario">Adicionar</button>
          </form>

          {pendentes.length === 0 ? <p className="vazio lista-vazia">Nada por comprar neste mês.</p> : CATEGORIAS.map((c) => {
            const itens = pendentes.filter((x) => x.cat === c.id)
            return itens.length ? (
              <div key={c.id} className="grupo-lista">
                <h4>{c.nome}</h4>
                <ul className="itens">
                  {itens.map((x) => (
                    <li key={x.id}>
                      <label className="opcao item-nome">
                        <input type="checkbox" checked={false} onChange={() => store.alterar((l) => alternarItem(l, chave, x.id, Date.now()))} />
                        {x.name}{x.qty ? ` (${x.qty})` : ''}
                      </label>
                      <button type="button" className="remover" aria-label={`Remover ${x.name}`} onClick={() => comDesfazer(`Removido: ${x.name}`, () => store.alterar((l) => removerItem(l, chave, x.id)))}>×</button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null
          })}

          <div className="sugestoes acoes-lista">
            <button type="button" className="sugestao" onClick={trazer}>↺ Trazer do mês anterior</button>
            <button type="button" className="sugestao" onClick={() => void copiarLista()}>Copiar lista</button>
          </div>

          {comprados.length ? (
            <div className="grupo-lista">
              <div className="momento-topo">
                <h4>Comprados ({comprados.length})</h4>
                <button type="button" className="sugestao" onClick={() => comDesfazer('Comprados retirados da lista', () => store.alterar((l) => limparComprados(l, chave)))}>Retirar comprados</button>
              </div>
              <ul className="itens">
                {comprados.map((x) => (
                  <li key={x.id}>
                    <label className="opcao item-nome riscado">
                      <input type="checkbox" checked onChange={() => store.alterar((l) => alternarItem(l, chave, x.id, Date.now()))} />
                      {x.name}{x.qty ? ` (${x.qty})` : ''}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
        </main>

        <aside className="dia-lateral coluna-larga" aria-label="Gastos">
        <section className="cartao">
          <div className="refeicoes-topo">
            <h3>Gasto do mês</h3>
            <p className="valor">{formatarEuros(total)}</p>
          </div>
          <FormCompra
            key={chave}
            chave={chave}
            hoje={hoje}
            temComprados={comprados.length > 0}
            onRegistar={(d) => comDesfazer(`Compra registada: ${formatarEuros(d.amount)}`, () => store.alterar((l) => registarCompra(l, chave, d, novo())))}
          />
          {mes.buys.length ? (
            <ul className="itens lista-compras">
              {[...mes.buys].sort((a, b) => b.date.localeCompare(a.date)).map((b) => (
                <li key={b.id}>
                  <span className="item-nome">{formatarData(b.date)} · {LOJAS.find((l) => l.id === b.store)?.nome ?? 'Normal'}{b.note ? ` · ${b.note}` : ''}</span>
                  <small>{formatarEuros(b.amount)}</small>
                  <button type="button" className="remover" aria-label={`Remover compra de ${formatarData(b.date)}`} onClick={() => comDesfazer('Compra removida', () => store.alterar((l) => removerCompra(l, chave, b.id)))}>×</button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
        </aside>
      </div>
    </div>
  )
}
