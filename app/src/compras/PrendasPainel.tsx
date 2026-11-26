import { useState, type FormEvent } from 'react'
import { formatarEuros, lerValor, type Lista, type ListaStore } from './lista'
import {
  ESTADOS_PRENDA,
  adicionarPrenda,
  alterarPrenda,
  anoDasPrendas,
  definirOrcamento,
  definirOrcamentoPessoa,
  finalizarPessoa,
  pessoaFinalizada,
  orcamentoDaPessoa,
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

const valorEmTexto = (c?: number) => (c ? (c / 100).toFixed(2).replace('.', ',') : '')

export function PrendasPainel({ store, lista, hoje, comDesfazer, novoId = () => crypto.randomUUID() }: Props) {
  const [ano, setAno] = useState(() => anoDasPrendas(hoje))
  const [para, setPara] = useState('')
  const [ideia, setIdeia] = useState('')
  const [preco, setPreco] = useState('')
  const [estado, setEstado] = useState<EstadoPrenda>('ideia')
  const [erro, setErro] = useState('')
  const [orcTexto, setOrcTexto] = useState<string | null>(null)

  const prendas = prendasDoAno(lista, ano)
  // As pessoas já finalizadas passam para o fim.
  const grupos = porPessoa(prendas).sort((a, b) => Number(pessoaFinalizada(a.prendas)) - Number(pessoaFinalizada(b.prendas)))
  const r = resumoPrendas(lista, ano)
  const pessoas = pessoasConhecidas(lista)

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!para.trim()) return setErro('Escreve para quem é a prenda.')
    const centimos = preco.trim() ? lerValor(preco) : undefined
    if (centimos === null) return setErro('O preço não está certo (ex.: 25 ou 19,90).')
    setErro('')
    store.alterar((l) => adicionarPrenda(l, { id: novoId(), ano, para, ideia, preco: centimos, estado }))
    setIdeia('')
    setPreco('')
    setEstado('ideia')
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
        {r.semValor ? <span title="Pessoas sem orçamento nem preço: ainda não contam no previsto"><strong>{r.semValor}</strong> sem valor</span> : null}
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
        <select aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value as EstadoPrenda)}>
          {ESTADOS_PRENDA.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
        <button type="submit">Adicionar</button>
      </form>
      {erro ? <p className="erro" role="alert">{erro}</p> : null}

      {grupos.length ? grupos.map((g) => {
        const soma = g.prendas.reduce((s, p) => s + (p.preco ?? 0), 0)
        const prontas = g.prendas.every((p) => p.estado !== 'ideia')
        const orcP = orcamentoDaPessoa(lista, ano, g.para)
        const passouP = orcP !== null && soma > orcP
        const finalizar = (sim: boolean) => store.alterar((l) => finalizarPessoa(l, ano, g.para, sim))
        if (pessoaFinalizada(g.prendas)) return (
          <div key={g.para} className="prendas-pessoa prendas-finalizada">
            <div className="prendas-pessoa-topo">
              <h4>
                ✓ {g.para}
                <span className="detalhe"> · Finalizado · {g.prendas.length} {g.prendas.length === 1 ? 'prenda' : 'prendas'}{soma ? <> · {formatarEuros(soma)}</> : null}</span>
              </h4>
              <button type="button" className="secundario" aria-label={`Reabrir prendas de ${g.para}`} onClick={() => finalizar(false)}>Reabrir</button>
            </div>
            <p className="detalhe">{g.prendas.map((p) => p.ideia || 'sem nome').join(' · ')}</p>
          </div>
        )
        return (
          <div key={g.para} className="prendas-pessoa">
            <div className="prendas-pessoa-topo">
              <h4>
                {prontas ? '✓ ' : ''}{g.para}
                {soma || orcP !== null ? (
                  <span className={passouP ? 'detalhe prendas-passou' : 'detalhe'}> · {formatarEuros(soma)}{orcP !== null ? <> de {formatarEuros(orcP)}</> : null}</span>
                ) : null}
              </h4>
              <OrcamentoPessoa
                key={`o${orcP ?? 0}`}
                para={g.para}
                valor={orcP}
                erro={setErro}
                guardar={(c) => store.alterar((l) => definirOrcamentoPessoa(l, ano, g.para, c))}
              />
              <button type="button" className="secundario" aria-label={`Finalizar prendas de ${g.para}`} onClick={() => finalizar(true)}>Finalizar</button>
            </div>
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
                  <button
                    type="button"
                    className="secundario quadrado"
                    aria-label={`Tirar prenda para ${p.para}`}
                    onClick={() => comDesfazer(`Prenda para ${p.para} tirada`, () => store.alterar((l) => removerPrenda(l, p.id)))}
                  >×</button>
                </li>
              ))}
            </ul>
            <MaisUmaPrenda
              para={g.para}
              erro={setErro}
              adicionar={(ideia, preco, estado) => store.alterar((l) => adicionarPrenda(l, { id: novoId(), ano, para: g.para, ideia, preco, estado }))}
            />
          </div>
        )
      }) : <p className="vazio">Ainda não há prendas para {ano}.</p>}
    </section>
  )
}

/** Mais uma prenda para a mesma pessoa, cada uma com o seu valor. */
function MaisUmaPrenda({ para, erro, adicionar }: { para: string; erro: (t: string) => void; adicionar: (ideia: string, preco: number | undefined, estado: EstadoPrenda) => void }) {
  const [ideia, setIdeia] = useState('')
  const [preco, setPreco] = useState('')
  const [estado, setEstado] = useState<EstadoPrenda>('ideia')

  function juntar(e: FormEvent) {
    e.preventDefault()
    if (!ideia.trim() && !preco.trim()) return
    const centimos = preco.trim() ? lerValor(preco) : undefined
    if (centimos === null) return erro('O preço não está certo (ex.: 25 ou 19,90).')
    erro('')
    adicionar(ideia, centimos, estado)
    setIdeia('')
    setPreco('')
    setEstado('ideia')
  }

  return (
    <form className="prenda prenda-mais" onSubmit={juntar}>
      <input autoComplete="off" aria-label={`Outra prenda para ${para}`} placeholder="+ outra prenda" value={ideia} onChange={(e) => setIdeia(e.target.value)} />
      <input inputMode="decimal" autoComplete="off" aria-label={`Preço da outra prenda para ${para}`} placeholder="€" value={preco} onChange={(e) => setPreco(e.target.value)} />
      <select aria-label={`Estado da outra prenda para ${para}`} value={estado} onChange={(e) => setEstado(e.target.value as EstadoPrenda)}>
        {ESTADOS_PRENDA.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
      </select>
      <button type="submit" className="secundario">Juntar</button>
    </form>
  )
}

/** Quanto se quer gastar com esta pessoa; em branco, sem limite. */
function OrcamentoPessoa({ para, valor, erro, guardar }: { para: string; valor: number | null; erro: (t: string) => void; guardar: (c: number | null) => void }) {
  const [texto, setTexto] = useState(() => valorEmTexto(valor ?? undefined))

  function fechar() {
    const c = texto.trim() ? lerValor(texto) : null
    if (texto.trim() && c === null) { setTexto(valorEmTexto(valor ?? undefined)); return erro('O orçamento não está certo (ex.: 50).') }
    erro('')
    if (c !== valor) guardar(c)
  }

  return (
    <label className="prendas-orc">
      Orçamento
      <input
        inputMode="decimal"
        aria-label={`Orçamento para ${para}`}
        placeholder="sem limite"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={fechar}
        onKeyDown={(e) => { if (e.key === 'Enter') fechar() }}
      />
    </label>
  )
}
