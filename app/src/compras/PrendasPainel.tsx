import { useState, type FormEvent } from 'react'
import { QUEM_NAO_GOSTA, formatarEuros, lerValor, type Lista, type ListaStore, type QuemNaoGosta } from './lista'
import {
  ESTADOS_PRENDA,
  adicionarPrenda,
  alterarPrenda,
  anoDasPrendas,
  definirOrcamento,
  pessoasConhecidas,
  porPessoa,
  prendasDoAno,
  removerPrenda,
  resumoPrendas,
  type EstadoPrenda,
} from './prendas'

type Props = {
  store: ListaStore
  lista: Lista
  hoje: string
  comDesfazer: (texto: string, alteracao: () => void) => void
  novoId?: () => string
}

const lerQuem = (v: string) => (QUEM_NAO_GOSTA.includes(v as QuemNaoGosta) ? (v as QuemNaoGosta) : undefined)
const valorEmTexto = (c?: number) => (c ? (c / 100).toFixed(2).replace('.', ',') : '')

export function PrendasPainel({ store, lista, hoje, comDesfazer, novoId = () => crypto.randomUUID() }: Props) {
  const [ano, setAno] = useState(() => anoDasPrendas(hoje))
  const [para, setPara] = useState('')
  const [ideia, setIdeia] = useState('')
  const [preco, setPreco] = useState('')
  const [quem, setQuem] = useState('')
  const [erro, setErro] = useState('')
  const [orcTexto, setOrcTexto] = useState<string | null>(null)

  const prendas = prendasDoAno(lista, ano)
  const grupos = porPessoa(prendas)
  const r = resumoPrendas(lista, ano)
  const pessoas = pessoasConhecidas(lista)

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!para.trim()) return setErro('Escreve para quem é a prenda.')
    const centimos = preco.trim() ? lerValor(preco) : undefined
    if (centimos === null) return setErro('O preço não está certo (ex.: 25 ou 19,90).')
    setErro('')
    store.alterar((l) => adicionarPrenda(l, { id: novoId(), ano, para, ideia, preco: centimos, quem: lerQuem(quem) }))
    setIdeia('')
    setPreco('')
  }

  function guardarOrcamento() {
    if (orcTexto === null) return
    const c = orcTexto.trim() ? lerValor(orcTexto) : null
    if (orcTexto.trim() && c === null) return setErro('O orçamento não está certo (ex.: 300).')
    setErro('')
    store.alterar((l) => definirOrcamento(l, ano, c))
    setOrcTexto(null)
  }

  const passou = r.orcamento !== null && r.previsto > r.orcamento

  return (
    <section className="cartao prendas" aria-label="Prendas de Natal">
      <div className="prendas-topo">
        <h3>🎄 Prendas de Natal</h3>
        <div className="dia-nav">
          <button type="button" className="secundario" aria-label="Ano anterior" onClick={() => setAno((a) => a - 1)}>‹</button>
          <strong className="relatorio-mes">{ano}</strong>
          <button type="button" className="secundario" aria-label="Ano seguinte" onClick={() => setAno((a) => a + 1)}>›</button>
        </div>
      </div>
      <p className="detalhe">Ideias, compras e embrulhos para o Natal. Com a Casa partilhada, a Marta vê e altera esta mesma lista.</p>

      <div className="prendas-resumo" role="status">
        <span><strong>{r.total}</strong> {r.total === 1 ? 'prenda' : 'prendas'}</span>
        <span><strong>{r.porComprar}</strong> por comprar</span>
        <span>Gasto <strong>{formatarEuros(r.gasto)}</strong></span>
        <span className={passou ? 'prendas-passou' : undefined}>Previsto <strong>{formatarEuros(r.previsto)}</strong>{r.orcamento !== null ? <> de {formatarEuros(r.orcamento)}</> : null}</span>
        <label className="prendas-orc">
          Orçamento
          <input
            inputMode="decimal"
            aria-label={`Orçamento para ${ano}`}
            placeholder="sem limite"
            value={orcTexto ?? valorEmTexto(r.orcamento ?? undefined)}
            onChange={(e) => setOrcTexto(e.target.value)}
            onBlur={guardarOrcamento}
            onKeyDown={(e) => { if (e.key === 'Enter') guardarOrcamento() }}
          />
        </label>
      </div>

      <form className="prendas-form" onSubmit={adicionar}>
        <input name="para" list="prendas-pessoas" autoComplete="off" aria-label="Para quem" placeholder="Para quem" value={para} onChange={(e) => setPara(e.target.value)} />
        <datalist id="prendas-pessoas">{pessoas.map((p) => <option key={p} value={p} />)}</datalist>
        <input name="ideia" autoComplete="off" aria-label="Prenda" placeholder="Prenda ou ideia" value={ideia} onChange={(e) => setIdeia(e.target.value)} />
        <input name="preco" inputMode="decimal" autoComplete="off" aria-label="Preço" placeholder="€" value={preco} onChange={(e) => setPreco(e.target.value)} />
        <select aria-label="Quem trata" value={quem} onChange={(e) => setQuem(e.target.value)}>
          <option value="">Os dois</option>
          {QUEM_NAO_GOSTA.map((q) => <option key={q} value={q}>{q}</option>)}
        </select>
        <button type="submit">Adicionar</button>
      </form>
      {erro ? <p className="erro" role="alert">{erro}</p> : null}

      {grupos.length ? grupos.map((g) => {
        const soma = g.prendas.reduce((s, p) => s + (p.preco ?? 0), 0)
        const prontas = g.prendas.every((p) => p.estado !== 'ideia')
        return (
          <div key={g.para} className="prendas-pessoa">
            <h4>{prontas ? '✓ ' : ''}{g.para}{soma ? <span className="detalhe"> · {formatarEuros(soma)}</span> : null}</h4>
            <ul>
              {g.prendas.map((p) => (
                <li key={p.id} className={`prenda prenda-${p.estado}`}>
                  <input
                    key={`i${p.ideia}`}
                    className="prenda-ideia"
                    aria-label={`Prenda para ${p.para}`}
                    placeholder="Ideia por decidir"
                    defaultValue={p.ideia}
                    onBlur={(e) => { if (e.target.value.trim() !== p.ideia) store.alterar((l) => alterarPrenda(l, p.id, { ideia: e.target.value.trim() })) }}
                  />
                  <input
                    key={`p${p.preco ?? 0}`}
                    className="prenda-preco"
                    inputMode="decimal"
                    aria-label={`Preço da prenda para ${p.para}`}
                    placeholder="€"
                    defaultValue={valorEmTexto(p.preco)}
                    onBlur={(e) => {
                      const c = e.target.value.trim() ? lerValor(e.target.value) : undefined
                      if (c === null) { e.target.value = valorEmTexto(p.preco); return setErro('O preço não está certo (ex.: 25 ou 19,90).') }
                      if (c !== p.preco) store.alterar((l) => alterarPrenda(l, p.id, { preco: c }))
                    }}
                  />
                  <select aria-label={`Estado da prenda para ${p.para}`} value={p.estado} onChange={(e) => store.alterar((l) => alterarPrenda(l, p.id, { estado: e.target.value as EstadoPrenda }))}>
                    {ESTADOS_PRENDA.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                  </select>
                  <select aria-label={`Quem trata da prenda para ${p.para}`} value={p.quem ?? ''} onChange={(e) => store.alterar((l) => alterarPrenda(l, p.id, { quem: lerQuem(e.target.value) }))}>
                    <option value="">os dois</option>
                    {QUEM_NAO_GOSTA.map((q) => <option key={q} value={q}>{q}</option>)}
                  </select>
                  <button
                    type="button"
                    className="secundario quadrado"
                    aria-label={`Tirar prenda para ${p.para}`}
                    onClick={() => comDesfazer(`Prenda para ${p.para} tirada`, () => store.alterar((l) => removerPrenda(l, p.id)))}
                  >×</button>
                </li>
              ))}
            </ul>
          </div>
        )
      }) : <p className="vazio">Ainda não há prendas para {ano}.</p>}
    </section>
  )
}
