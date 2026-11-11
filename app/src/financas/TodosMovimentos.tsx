import { OpcoesCategoria } from './OpcoesCategoria'
import { useState } from 'react'
import { formatarEuros } from '../compras/lista'
import {
  SEM_CATEGORIA,
  classificar,
  classificarSoEste,
  filtrarMovimentos,
  mesesComDados,
  quantosIguais,
  tipoDe,
  type EstadoFinancas,
  type FiltroMovimentos,
  type Movimento,
} from './movimentos'

const POR_PAGINA = 100
const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const nomeMes = (mes: string) => FORMATO_MES.format(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 1))
const ORIGEM: Record<string, string> = { manual: 'Escolhida por ti', regra: 'Associação', ia: 'Sugerida pelo modelo' }

type Desfazer = { texto: string; antes: EstadoFinancas; id: string; categoria: string; iguais: number }

export function TodosMovimentos({ estado, onMudar, textoInicial }: { estado: EstadoFinancas; onMudar: (e: EstadoFinancas) => void; textoInicial?: string }) {
  const [filtro, setFiltro] = useState<FiltroMovimentos>({ tipo: textoInicial ? '' : 'despesa', categoria: '', periodo: '', texto: textoInicial ?? '' })
  const [limite, setLimite] = useState(POR_PAGINA)
  const [desfazer, setDesfazer] = useState<Desfazer | null>(null)

  const mudarFiltro = (p: Partial<FiltroMovimentos>) => {
    setFiltro({ ...filtro, ...p })
    setLimite(POR_PAGINA)
  }
  const meses = mesesComDados(estado).reverse()
  const anos = [...new Set(meses.map((m) => m.slice(0, 4)))]
  const semCategoria = filtrarMovimentos(estado, { ...filtro, categoria: '' })
  const contagens = new Map<string, number>()
  for (const m of semCategoria) contagens.set(m.categoria ?? SEM_CATEGORIA, (contagens.get(m.categoria ?? SEM_CATEGORIA) ?? 0) + 1)
  const opcoes = [...contagens].sort(([a], [b]) => a.localeCompare(b, 'pt'))
  const lista = filtro.categoria && !contagens.has(filtro.categoria) ? [] : filtrarMovimentos(estado, filtro)
  const total = lista.reduce((s, m) => s + Math.abs(m.centimos), 0)

  function mudarCategoria(m: Movimento, categoria: string) {
    const novo = classificarSoEste(estado, m.id, categoria)
    setDesfazer({ texto: `«${m.comerciante}» passou para ${categoria}.`, antes: estado, id: m.id, categoria, iguais: quantosIguais(estado, m.id) })
    onMudar(novo)
  }

  return (
    <section className="cartao bloco-financas">
      <h3>Todos os movimentos</h3>
      <div className="filtros-movimentos">
        <label>Tipo
          <select value={filtro.tipo} onChange={(e) => mudarFiltro({ tipo: e.target.value as FiltroMovimentos['tipo'], categoria: '' })}>
            <option value="despesa">Despesas</option>
            <option value="entrada">Entradas</option>
            <option value="">Tudo</option>
          </select>
        </label>
        <label>Categoria
          <select value={filtro.categoria} onChange={(e) => mudarFiltro({ categoria: e.target.value })}>
            <option value="">Todas ({semCategoria.length})</option>
            {opcoes.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}
          </select>
        </label>
        <label>Período
          <select value={filtro.periodo} onChange={(e) => mudarFiltro({ periodo: e.target.value })}>
            <option value="">Tudo</option>
            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
            {meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
          </select>
        </label>
        <label>Procurar
          <input type="search" autoComplete="off" placeholder="Parte da descrição…" value={filtro.texto} onChange={(e) => mudarFiltro({ texto: e.target.value })} />
        </label>
      </div>

      <p role="status"><strong>{lista.length} {lista.length === 1 ? 'movimento' : 'movimentos'}</strong> · {formatarEuros(total)}</p>

      <div aria-live="polite" className="refeicoes-aviso">
        {desfazer ? (
          <>
            <span>{desfazer.texto}</span>
            {desfazer.iguais ? (
              <button type="button" className="secundario" onClick={() => {
                onMudar(classificar(estado, desfazer.id, desfazer.categoria))
                setDesfazer({ ...desfazer, texto: `Aplicado a mais ${desfazer.iguais} e aos próximos iguais.`, iguais: 0 })
              }}>Aplicar a mais {desfazer.iguais} {desfazer.iguais === 1 ? 'igual' : 'iguais'}</button>
            ) : null}
            <button type="button" className="secundario" onClick={() => { onMudar(desfazer.antes); setDesfazer(null) }}>Anular</button>
          </>
        ) : null}
      </div>

      {lista.length ? (
        <div className="tabela-rolar">
          <table className="tabela-orcamento tabela-movimentos">
            <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Valor</th><th scope="col">Categoria</th><th scope="col">Como foi escolhida</th></tr></thead>
            <tbody>
              {lista.slice(0, limite).map((m) => (
                <tr key={m.id}>
                  <td>{m.data.split('-').reverse().join('/')}</td>
                  <th scope="row">{m.descricao || m.comerciante}</th>
                  <td>{tipoDe(m.centimos) === 'entrada' ? '+' : '−'}{formatarEuros(Math.abs(m.centimos))}</td>
                  <td>
                    <select aria-label={`Categoria de ${m.comerciante} em ${m.data}`} value={m.categoria ?? ''} onChange={(e) => { if (e.target.value) mudarCategoria(m, e.target.value) }}>
                      {m.categoria ? null : <option value="">{SEM_CATEGORIA}</option>}
                      <OpcoesCategoria estado={estado} tipo={tipoDe(m.centimos)} />
                    </select>
                  </td>
                  <td><small>{m.origem ? ORIGEM[m.origem] : '—'}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="vazio">Nenhum movimento com estes filtros.</p>}
      {lista.length > limite ? <button type="button" className="secundario" onClick={() => setLimite(limite + POR_PAGINA)}>Mostrar mais ({lista.length - limite})</button> : null}
      <p className="detalhe">Mudar aqui altera só esse movimento, e o que escolheres fica marcado como teu. Se houver outros iguais, podes aplicar-lhes a mesma categoria e aos próximos. «Transferência interna» e «Ignorar» não contam como despesa.</p>
    </section>
  )
}
