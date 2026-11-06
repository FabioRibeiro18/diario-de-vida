import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { formatarEuros } from '../compras/lista'
import type { KeyValue } from '../dados/dayStore'
import { formatarData } from '../dados/resumoDia'
import type { PedirIa } from '../ia/ia'
import { ExtratoInvalido, lerExtratoBpi, type ItemTexto } from './extratoBpi'
import { adicionarCategoria, categoriasDe, classificar, guardarEstado, importarExtrato, lerEstado, limparSugestoes, mesesComDados, resumirMes, sugerirCategorias, type EstadoFinancas } from './movimentos'

type Props = {
  uid: string
  storage: KeyValue
  lerPdf: (f: File) => Promise<ItemTexto[][]>
  pedirLocal: PedirIa
}

const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })

function nomeMes(mes: string) {
  const [a, m] = mes.split('-').map(Number)
  return FORMATO_MES.format(new Date(a, m - 1, 1))
}

export function FinancasPage({ uid, storage, lerPdf, pedirLocal }: Props) {
  const [estado, setEstado] = useState<EstadoFinancas>(() => lerEstado(storage, uid))
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [novaCategoria, setNovaCategoria] = useState('')
  const campo = useRef<HTMLInputElement>(null)

  const categorias = categoriasDe(estado)
  const meses = mesesComDados(estado)
  const mes = mesEscolhido && meses.includes(mesEscolhido) ? mesEscolhido : meses[meses.length - 1]
  const resumo = mes ? resumirMes(estado, mes) : null
  const maior = resumo?.porCategoria[0]?.centimos ?? 1
  const posicao = mes ? meses.indexOf(mes) : -1

  function atualizar(novo: EstadoFinancas) {
    setEstado(novo)
    guardarEstado(storage, uid, novo)
  }

  async function importar(ficheiro: File) {
    setErro('')
    setAviso('')
    setOcupado(true)
    try {
      const r = importarExtrato(estado, lerExtratoBpi(await lerPdf(ficheiro)))
      atualizar(r.estado)
      setMesEscolhido(null)
      let sugeridos = 0
      let semIa = false
      try {
        const s = await sugerirCategorias(r.estado, pedirLocal)
        sugeridos = s.sugeridos
        atualizar(s.estado)
      } catch (e) {
        semIa = true
        console.error('Sugestões de categorias:', e)
      }
      setAviso(
        `Saldos verificados. ${r.novos} movimentos novos e ${r.repetidos} já importados.`
        + (sugeridos ? ` O modelo local sugeriu a categoria de ${sugeridos}.` : '')
        + (semIa ? ' O modelo local não respondeu, por isso escolhe as categorias à mão.' : ''),
      )
    } catch (e) {
      setErro(e instanceof ExtratoInvalido ? e.message : 'Não foi possível ler este PDF. Confirma que é um extrato do BPI, sem palavra-passe.')
      console.error('Importar extrato:', e)
    } finally {
      setOcupado(false)
      if (campo.current) campo.current.value = ''
    }
  }

  async function sugerirDeNovo() {
    setErro('')
    setAviso('')
    setOcupado(true)
    const limpo = limparSugestoes(estado)
    atualizar(limpo)
    try {
      const s = await sugerirCategorias(limpo, pedirLocal)
      atualizar(s.estado)
      setAviso(`O modelo local sugeriu a categoria de ${s.sugeridos} movimentos. Os restantes ficam para escolheres.`)
    } catch (e) {
      console.error('Sugestões de categorias:', e)
      setErro('O modelo local não respondeu. Abre o Ollama e tenta de novo.')
    } finally {
      setOcupado(false)
    }
  }

  function criarCategoria(e: FormEvent) {
    e.preventDefault()
    const novo = adicionarCategoria(estado, novaCategoria)
    if (novo === estado) {
      setErro(novaCategoria.trim() ? 'Essa categoria já existe.' : 'Escreve o nome da categoria.')
      return
    }
    setErro('')
    atualizar(novo)
    setAviso(`Categoria «${novaCategoria.trim()}» criada.`)
    setNovaCategoria('')
  }

  function escolher(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) void importar(f)
  }

  function largar(e: DragEvent) {
    e.preventDefault()
    const f = e.dataTransfer.files[0]
    if (f) void importar(f)
  }

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Finanças</h2>
        {mes ? (
          <div className="dia-nav">
            <button type="button" className="secundario quadrado" aria-label="Mês anterior" disabled={posicao <= 0} onClick={() => setMesEscolhido(meses[posicao - 1])}>‹</button>
            <strong className="relatorio-mes">{nomeMes(mes)}</strong>
            <button type="button" className="secundario quadrado" aria-label="Mês seguinte" disabled={posicao >= meses.length - 1} onClick={() => setMesEscolhido(meses[posicao + 1])}>›</button>
          </div>
        ) : null}
      </div>

      <section className="cartao zona-importar" onDragOver={(e) => e.preventDefault()} onDrop={largar}>
        <div>
          <h3>Importar extrato do BPI</h3>
          <p className="detalhe">Larga aqui o PDF ou escolhe o ficheiro. Os movimentos ficam só neste computador.</p>
        </div>
        <label className={`botao-ficheiro${ocupado ? ' ocupado' : ''}`}>
          {ocupado ? 'A importar…' : 'Escolher PDF'}
          <input ref={campo} className="so-leitor" type="file" accept="application/pdf,.pdf" disabled={ocupado} onChange={escolher} />
        </label>
      </section>
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      {aviso ? <p role="status" className="detalhe">{aviso}</p> : null}

      {resumo ? (
        <>
          <section className="faixa" aria-label="Resumo do mês">
            <div><span>Entradas</span><strong>{formatarEuros(resumo.entradas)}</strong></div>
            <div><span>Saídas</span><strong>{formatarEuros(resumo.saidas)}</strong></div>
            <div><span>Diferença</span><strong className="realce">{formatarEuros(resumo.entradas - resumo.saidas)}</strong></div>
            <div><span>Por rever</span><strong>{resumo.porRever.length}</strong></div>
          </section>

          <div className="dia-colunas">
            <main className="dia-principal">
              {resumo.porRever.length ? (
                <section className="cartao">
                  <h3>Por rever ({resumo.porRever.length})</h3>
                  <p className="detalhe">Ao escolher, a app aprende e aplica aos restantes movimentos do mesmo comerciante.</p>
                  <div className="acoes"><button type="button" className="secundario" disabled={ocupado} onClick={() => void sugerirDeNovo()}>{ocupado ? 'A sugerir…' : 'Sugerir de novo'}</button></div>
                  <ul className="lista-linhas">
                    {resumo.porRever.map((m) => (
                      <li key={m.id} className="movimento">
                        <div className="item-nome">
                          <span>{m.comerciante}</span>
                          <small>{formatarData(m.data)} · {formatarEuros(m.centimos)}{m.origem === 'ia' ? ' · sugestão do modelo local' : ''}</small>
                        </div>
                        <select aria-label={`Categoria de ${m.comerciante}`} value={m.categoria ?? ''} onChange={(e) => e.target.value && atualizar(classificar(estado, m.id, e.target.value))}>
                          <option value="">Escolher…</option>
                          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section className="cartao">
                <h3>Todos os movimentos ({resumo.movimentos.length})</h3>
                <ul className="lista-linhas">
                  {resumo.movimentos.map((m) => (
                    <li key={m.id} className="movimento">
                      <div className="item-nome">
                        <span>{m.comerciante}</span>
                        <small>{formatarData(m.data)}{m.origem === 'ia' ? ' · sugestão do modelo local' : ''}</small>
                      </div>
                      <strong className="valor-movimento">{formatarEuros(m.centimos)}</strong>
                      <select aria-label={`Alterar categoria de ${m.comerciante}`} value={m.categoria ?? ''} onChange={(e) => e.target.value && atualizar(classificar(estado, m.id, e.target.value))}>
                        <option value="">Sem categoria</option>
                        {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </li>
                  ))}
                </ul>
              </section>
            </main>

            <aside className="dia-lateral coluna-larga" aria-label="Despesas por categoria">
              <section className="cartao">
                <h3>Nova categoria</h3>
                <form className="form-lista-curta" onSubmit={criarCategoria}>
                  <input name="categoria" autoComplete="off" aria-label="Nome da nova categoria" placeholder="Por exemplo, Saúde…" value={novaCategoria} onChange={(e) => setNovaCategoria(e.target.value)} />
                  <button type="submit" className="secundario">Criar</button>
                </form>
              </section>
              <section className="cartao">
                <h3>Para onde foi o dinheiro</h3>
                {resumo.porCategoria.length === 0 ? <p className="vazio">Ainda sem despesas classificadas neste mês.</p> : (
                  <ul className="barras">
                    {resumo.porCategoria.map((c) => (
                      <li key={c.categoria}>
                        <div className="barras-rotulo"><span>{c.categoria}</span><strong>{formatarEuros(c.centimos)}</strong></div>
                        <div className="barra" aria-hidden="true"><i style={{ width: `${(c.centimos / maior) * 100}%` }} /></div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </>
      ) : <p className="vazio">Ainda não importaste nenhum extrato.</p>}
    </div>
  )
}
