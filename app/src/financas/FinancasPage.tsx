import type { ParteFinancas } from './SubmenuFinancas'
import { dataLocal } from '../dados/resumoDia'
import { AnaliseGastos } from './AnaliseGastos'
import { CertificadosPage } from './CertificadosPage'
import { CopiaFinancas } from './CopiaFinancas'
import { EmprestimosPage } from './EmprestimosPage'
import { EstatisticasFinancas } from './EstatisticasFinancas'
import { PartilhaFinancas } from './PartilhaFinancas'
import { ChaveErrada, criarSincro, juntarFinancas, type RemoteFinancas } from './sincroFinancas'
import { LinhasObjetivos, OrcamentoView } from './OrcamentoView'
import { TodosMovimentos } from './TodosMovimentos'
import { VistaSimples } from './VistaSimples'
import { ORCAMENTO_VAZIO } from './orcamento'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { formatarEuros } from '../compras/lista'
import { formatarData } from '../dados/resumoDia'
import type { PedirIa } from '../ia/ia'
import { ExtratoInvalido, lerExtratoBpi, type ItemTexto } from './extratoBpi'
import {
  ESTADO_VAZIO,
  adicionarCategoria,
  aplicarSugestoes,
  alterarAssociacao,
  carregarEstado,
  categoriasDe,
  classificar,
  exportarAssociacoes,
  importarAssociacoes,
  importarExtrato,
  limparSugestoes,
  listarAssociacoes,
  mesesComDados,
  removerAssociacao,
  resumirMes,
  sugerirCategorias,
  tipoDe,
  type Cofre,
  type EstadoFinancas,
  type LadoDoMes,
  type Movimento,
} from './movimentos'

type Props = {
  uid: string
  cofre: Cofre
  armazemAntigo: { getItem(k: string): string | null; removeItem(k: string): void }
  lerPdf: (f: File) => Promise<ItemTexto[][]>
  pedirLocal: PedirIa
  parte?: ParteFinancas
  guardarFicheiro: (nome: string, conteudo: string, tipo: string) => void
  remoto?: RemoteFinancas
  copiar?: (texto: string) => Promise<void>
  pesquisa?: { texto: string; n: number } | null
}

type Vista = 'despesas' | 'entradas' | 'movimentos' | 'associacoes' | 'orcamento'

const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })

function nomeMes(mes: string) {
  const [a, m] = mes.split('-').map(Number)
  return FORMATO_MES.format(new Date(a, m - 1, 1))
}

function SeletorCategoria({ estado, m, rotulo, vazio, onEscolher }: {
  estado: EstadoFinancas
  m: Movimento
  rotulo: string
  vazio: string
  onEscolher: (categoria: string) => void
}) {
  return (
    <select aria-label={`${rotulo} ${m.comerciante}`} value={m.categoria ?? ''} onChange={(e) => e.target.value && onEscolher(e.target.value)}>
      <option value="">{vazio}</option>
      {categoriasDe(estado, tipoDe(m.centimos)).map((c) => <option key={c} value={c}>{c}</option>)}
    </select>
  )
}

function Lado({ estado, dados, titulo, ocupado, onClassificar, onSugerir }: {
  estado: EstadoFinancas
  dados: LadoDoMes
  titulo: string
  ocupado: boolean
  onClassificar: (id: string, categoria: string) => void
  onSugerir: () => void
}) {
  const maior = dados.porCategoria[0]?.centimos ?? 1
  return (
    <div className="dia-colunas">
      <main className="dia-principal">
        {dados.porRever.length ? (
          <section className="cartao">
            <h3>Por rever ({dados.porRever.length})</h3>
            <p className="detalhe">Ao escolher, a app grava a associação e aplica-a a este comerciante nos próximos extratos.</p>
            <div className="acoes"><button type="button" className="secundario" disabled={ocupado} onClick={onSugerir}>{ocupado ? 'A sugerir…' : 'Sugerir de novo'}</button></div>
            <ul className="lista-linhas">
              {dados.porRever.map((m) => (
                <li key={m.id} className="movimento">
                  <div className="item-nome">
                    <span>{m.comerciante}</span>
                    <small>{formatarData(m.data)} · {formatarEuros(Math.abs(m.centimos))}{m.origem === 'ia' ? ' · sugestão do modelo local' : ''}</small>
                  </div>
                  <SeletorCategoria estado={estado} m={m} rotulo="Categoria de" vazio="Escolher…" onEscolher={(c) => onClassificar(m.id, c)} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="cartao">
          <h3>Todos os movimentos ({dados.movimentos.length})</h3>
          {dados.movimentos.length === 0 ? <p className="vazio">Sem movimentos neste mês.</p> : (
            <ul className="lista-linhas">
              {dados.movimentos.map((m) => (
                <li key={m.id} className="movimento">
                  <div className="item-nome">
                    <span>{m.comerciante}</span>
                    <small>{formatarData(m.data)}{m.origem === 'ia' ? ' · sugestão do modelo local' : ''}</small>
                  </div>
                  <strong className="valor-movimento">{formatarEuros(Math.abs(m.centimos))}</strong>
                  <SeletorCategoria estado={estado} m={m} rotulo="Alterar categoria de" vazio="Sem categoria" onEscolher={(c) => onClassificar(m.id, c)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <aside className="dia-lateral coluna-larga" aria-label={titulo}>
        <section className="cartao">
          <h3>{titulo}</h3>
          {dados.porCategoria.length === 0 ? <p className="vazio">Sem valores neste mês.</p> : (
            <ul className="barras">
              {dados.porCategoria.map((c) => (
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
  )
}

export function FinancasPage({ uid, cofre, armazemAntigo, lerPdf, pedirLocal, guardarFicheiro, parte = 'geral', remoto, copiar, pesquisa }: Props) {
  const [estado, setEstado] = useState<EstadoFinancas | null>(null)
  const [erroCofre, setErroCofre] = useState(false)
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(null)
  const [abaObjetivos, setAbaObjetivos] = useState<'objetivos' | 'linhas'>('objetivos')
  const [vista, setVista] = useState<Vista>(() => (pesquisa ? 'movimentos' : 'despesas'))
  const [hoje] = useState(() => dataLocal(new Date()))
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [novaCategoria, setNovaCategoria] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const campoAssociacoes = useRef<HTMLInputElement>(null)
  const fila = useRef<Promise<void>>(Promise.resolve())
  const maisRecente = useRef<EstadoFinancas | null>(null)
  const [simples, setSimples] = useState(() => {
    try { return window.localStorage.getItem(`dv2:${uid}:financas-simples`) === '1' } catch { return false }
  })
  useEffect(() => {
    maisRecente.current = estado
  }, [estado])

  useEffect(() => {
    let ativo = true
    carregarEstado(cofre, armazemAntigo, uid).then((e) => {
      if (ativo) setEstado(e)
    }).catch((e: unknown) => {
      console.error('Cofre das Finanças:', e)
      if (ativo) setErroCofre(true)
    })
    return () => {
      ativo = false
    }
  }, [cofre, armazemAntigo, uid])

  const sincro = useMemo(() => (remoto ? criarSincro(cofre, uid, remoto) : null), [remoto, cofre, uid])
  const aSincronizar = useRef(false)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const porEnviar = useRef(false)
  const [erroPartilha, setErroPartilha] = useState('')

  // Junta com o que a outra pessoa alterou. O que se escrever entretanto não se perde.
  async function sincronizar() {
    const enviado = maisRecente.current
    if (!sincro || !enviado || aSincronizar.current) return
    aSincronizar.current = true
    porEnviar.current = false
    try {
      const junto = await sincro.sincronizar(enviado)
      const agora = maisRecente.current ?? enviado
      const final = agora === enviado ? junto : juntarFinancas(enviado, agora, junto)
      if (JSON.stringify(final) !== JSON.stringify(agora)) guardarLocal(final)
      setErroPartilha('')
    } catch (e) {
      porEnviar.current = true
      setErroPartilha(e instanceof ChaveErrada ? 'O código das Finanças deste computador não abre os dados partilhados. Nada foi enviado.' : 'As Finanças não foram sincronizadas agora; continuam guardadas neste computador e seguem na próxima vez.')
    } finally {
      aSincronizar.current = false
    }
  }
  const sincronizarAtual = useRef(sincronizar)
  useEffect(() => { sincronizarAtual.current = sincronizar })

  useEffect(() => {
    if (!sincro || !estado) return
    if (maisRecente.current && !aSincronizar.current) void sincronizarAtual.current()
    // só ao abrir: as alterações pedem a sincronização em atualizar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sincro, estado === null])

  useEffect(() => {
    if (!sincro) return
    const voltou = () => void sincronizarAtual.current()
    window.addEventListener('focus', voltou)
    return () => {
      window.removeEventListener('focus', voltou)
      // ao sair da página não fica nada à espera
      if (temporizador.current) {
        clearTimeout(temporizador.current)
        temporizador.current = null
        void sincronizarAtual.current()
      }
    }
  }, [sincro])

  function guardarLocal(novo: EstadoFinancas) {
    maisRecente.current = novo
    setEstado(novo)
    const dados = JSON.stringify(novo)
    fila.current = fila.current.then(() => cofre.guardar(uid, dados)).catch((e: unknown) => {
      console.error('Guardar Finanças:', e)
      setErro('Não foi possível guardar neste computador. A última alteração pode perder-se ao fechar a app.')
    })
  }

  // As gravações seguem por ordem, para uma mais antiga nunca ficar por cima de uma recente.
  function atualizar(novo: EstadoFinancas) {
    guardarLocal(novo)
    if (!sincro) return
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => {
      temporizador.current = null
      void sincronizarAtual.current()
    }, 3000)
  }

  if (erroCofre) {
    return (
      <div className="pagina">
        <h2 className="titulo-pagina">Finanças</h2>
        <p role="alert" className="erro">Não foi possível abrir os dados cifrados das Finanças. Nada foi alterado. Confirma que estás na mesma conta do Windows e volta a abrir a app.</p>
      </div>
    )
  }
  if (!estado) return <div className="pagina"><h2 className="titulo-pagina">Finanças</h2><p role="status" className="vazio">A abrir…</p></div>

  const atual = estado ?? ESTADO_VAZIO
  const meses = mesesComDados(atual)
  const mes = mesEscolhido && meses.includes(mesEscolhido) ? mesEscolhido : meses[meses.length - 1]
  const resumo = mes ? resumirMes(atual, mes) : null
  const posicao = mes ? meses.indexOf(mes) : -1
  const associacoes = listarAssociacoes(atual)
  const nRever = resumo ? resumo.despesas.porRever.length + resumo.entradas.porRever.length : 0

  // Um extrato inválido não impede os outros: nunca entra nada de um ficheiro que não bata certo.
  async function importar(ficheiros: File[]) {
    if (!ficheiros.length) return
    setErro('')
    setAviso('')
    setOcupado(true)
    try {
      let corrente = atual
      let novos = 0
      let repetidos = 0
      const falhas: string[] = []
      for (const ficheiro of ficheiros) {
        try {
          const r = importarExtrato(corrente, lerExtratoBpi(await lerPdf(ficheiro)))
          corrente = r.estado
          novos += r.novos
          repetidos += r.repetidos
        } catch (e) {
          console.error('Importar extrato:', e)
          const motivo = e instanceof ExtratoInvalido ? e.message : 'Não foi possível ler este PDF. Confirma que é um extrato do BPI, em texto e sem palavra-passe.'
          falhas.push(ficheiros.length > 1 ? `${ficheiro.name}: ${motivo}` : motivo)
        }
      }
      if (falhas.length) setErro(falhas.join(' '))
      if (falhas.length === ficheiros.length) return
      atualizar(corrente)
      setMesEscolhido(null)
      let sugeridos = 0
      let semIa = false
      try {
        const s = await sugerirCategorias(corrente, pedirLocal)
        sugeridos = s.sugeridos
        atualizar(aplicarSugestoes(maisRecente.current ?? corrente, s.estado))
      } catch (e) {
        semIa = true
        console.error('Sugestões de categorias:', e)
      }
      const lidos = ficheiros.length - falhas.length
      setAviso(
        `${ficheiros.length > 1 ? `${lidos} de ${ficheiros.length} extratos importados. ` : ''}Saldos verificados. ${novos} movimentos novos e ${repetidos} já importados.`
        + (sugeridos ? ` O modelo local sugeriu a categoria de ${sugeridos}.` : '')
        + (semIa ? ' O modelo local não respondeu, por isso escolhe as categorias à mão.' : ''),
      )
    } finally {
      setOcupado(false)
      if (campo.current) campo.current.value = ''
    }
  }

  async function sugerirDeNovo() {
    setErro('')
    setAviso('')
    setOcupado(true)
    const limpo = limparSugestoes(atual)
    atualizar(limpo)
    try {
      const s = await sugerirCategorias(limpo, pedirLocal)
      atualizar(aplicarSugestoes(maisRecente.current ?? limpo, s.estado))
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
    const novo = adicionarCategoria(atual, novaCategoria)
    if (novo === atual) {
      setErro(novaCategoria.trim() ? 'Essa categoria já existe.' : 'Escreve o nome da categoria.')
      return
    }
    setErro('')
    atualizar(novo)
    setAviso(`Categoria «${novaCategoria.trim()}» criada.`)
    setNovaCategoria('')
  }

  function escolher(e: ChangeEvent<HTMLInputElement>) {
    void importar([...(e.target.files ?? [])])
  }

  function largar(e: DragEvent) {
    e.preventDefault()
    void importar([...e.dataTransfer.files])
  }

  function exportar() {
    guardarFicheiro('associacoes-financas.json', exportarAssociacoes(atual), 'application/json')
    setAviso('Cópia das associações criada. Tem os nomes dos comerciantes, por isso guarda-a num sítio seguro.')
  }

  async function importarLista(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    setErro('')
    setAviso('')
    try {
      const r = importarAssociacoes(atual, await f.text())
      atualizar(r.estado)
      setAviso(`${r.importadas} associações importadas.`)
    } catch (err) {
      console.error('Importar associações:', err)
      setErro('Este ficheiro não é uma cópia válida das associações. Nada foi alterado.')
    } finally {
      if (campoAssociacoes.current) campoAssociacoes.current.value = ''
    }
  }

  const separador = (id: Vista, nome: string) => (
    <button type="button" key={id} className="separador" aria-pressed={vista === id} onClick={() => setVista(id)}>{nome}</button>
  )

  const copia = (
    <>
      {erroPartilha ? <p role="alert" className="erro">{erroPartilha}</p> : null}
      {sincro ? <PartilhaFinancas sincro={sincro} estado={atual} onJuntado={guardarLocal} copiar={copiar} /> : null}
      <CopiaFinancas estado={atual} hoje={hoje} guardarFicheiro={guardarFicheiro} onRepor={(e) => atualizar(e)} />
    </>
  )
  const botaoSimples = (
    <button type="button" className="secundario" aria-pressed={simples} onClick={() => {
      setSimples(!simples)
      try { window.localStorage.setItem(`dv2:${uid}:financas-simples`, simples ? '0' : '1') } catch { /* fica só nesta sessão */ }
    }}>{simples ? 'Ver tudo' : 'Vista simples'}</button>
  )

  if (parte === 'geral' && simples && !pesquisa) {
    return (
      <div className="pagina">
        <div className="momento-topo">
          <h2 className="titulo-pagina">Finanças</h2>
          {botaoSimples}
        </div>
        {erro ? <p role="alert" className="erro">{erro}</p> : null}
        <VistaSimples estado={atual} orc={atual.orcamento ?? ORCAMENTO_VAZIO} hoje={hoje} />
        {copia}
      </div>
    )
  }

  if (parte === 'certificados') {
    return (
      <div className="pagina">
        <h2 className="titulo-pagina">Certificados de Aforro</h2>
        {erro ? <p role="alert" className="erro">{erro}</p> : null}
        {erroPartilha ? <p role="alert" className="erro">{erroPartilha}</p> : null}
        <CertificadosPage estado={atual} orc={atual.orcamento ?? ORCAMENTO_VAZIO} hoje={hoje} onMudar={(orcamento) => atualizar({ ...atual, orcamento })} />
      </div>
    )
  }

  if (parte === 'emprestimos') {
    return (
      <div className="pagina">
        <h2 className="titulo-pagina">Empréstimos</h2>
        {erro ? <p role="alert" className="erro">{erro}</p> : null}
        {erroPartilha ? <p role="alert" className="erro">{erroPartilha}</p> : null}
        <EmprestimosPage orc={atual.orcamento ?? ORCAMENTO_VAZIO} hoje={hoje} onMudar={(orcamento) => atualizar({ ...atual, orcamento })} />
      </div>
    )
  }

  if (parte === 'estatisticas') {
    return (
      <div className="pagina">
        <h2 className="titulo-pagina">Gráficos e estatísticas</h2>
        {erroPartilha ? <p role="alert" className="erro">{erroPartilha}</p> : null}
        <EstatisticasFinancas estado={atual} orc={atual.orcamento ?? ORCAMENTO_VAZIO} hoje={hoje} />
      </div>
    )
  }

  if (parte !== 'geral') {
    return (
      <div className="pagina">
        <h2 className="titulo-pagina">{parte === 'objetivos' ? 'Objetivos' : 'Investimentos'}</h2>
        {erro ? <p role="alert" className="erro">{erro}</p> : null}
        {parte === 'objetivos' ? (
          <div className="navegacao" role="group" aria-label="Abas dos objetivos">
            <button type="button" className="separador" aria-pressed={abaObjetivos === 'objetivos'} onClick={() => setAbaObjetivos('objetivos')}>Objetivos</button>
            <button type="button" className="separador" aria-pressed={abaObjetivos === 'linhas'} onClick={() => setAbaObjetivos('linhas')}>Linhas</button>
          </div>
        ) : null}
        {parte === 'objetivos' && abaObjetivos === 'linhas'
          ? <LinhasObjetivos orc={atual.orcamento ?? ORCAMENTO_VAZIO} onMudar={(orcamento) => atualizar({ ...atual, orcamento })} />
          : <OrcamentoView key={parte} parte={parte} estado={atual} orc={atual.orcamento ?? ORCAMENTO_VAZIO} hoje={hoje} onMudar={(orcamento) => atualizar({ ...atual, orcamento })} />}
      </div>
    )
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
          <p className="detalhe">Larga aqui os PDF ou escolhe um ou vários. Os movimentos ficam cifrados, só neste computador.</p>
        </div>
        <label className={`botao-ficheiro${ocupado ? ' ocupado' : ''}`}>
          {ocupado ? 'A importar…' : 'Escolher PDF'}
          <input ref={campo} className="so-leitor" type="file" accept="application/pdf,.pdf" multiple disabled={ocupado} onChange={escolher} />
        </label>
      </section>
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      {aviso ? <p role="status" className="detalhe">{aviso}</p> : null}

      {resumo && vista !== 'orcamento' && vista !== 'movimentos' ? (
        <section className="faixa" aria-label="Resumo do mês">
          <div><span>Entradas</span><strong>{formatarEuros(resumo.entradas.total)}</strong></div>
          <div><span>Despesas</span><strong>{formatarEuros(resumo.despesas.total)}</strong></div>
          <div><span>Diferença</span><strong className="realce">{formatarEuros(resumo.entradas.total - resumo.despesas.total)}</strong></div>
          <div><span>Por rever</span><strong>{nRever}</strong></div>
        </section>
      ) : null}

      <div className="navegacao" role="group" aria-label="Vista">
        {botaoSimples}
        {resumo ? separador('despesas', 'Despesas') : null}
        {resumo ? separador('entradas', 'Entradas') : null}
        {atual.movimentos.length ? separador('movimentos', 'Todos os movimentos') : null}
        {resumo || associacoes.length ? separador('associacoes', `Associações (${associacoes.length})`) : null}
        {separador('orcamento', 'Orçamento')}
      </div>
      {!resumo && !associacoes.length ? <p className="vazio">Ainda não importaste nenhum extrato.</p> : null}

      {vista === 'orcamento' ? (
        <OrcamentoView estado={atual} orc={atual.orcamento ?? ORCAMENTO_VAZIO} hoje={hoje} onMudar={(orcamento) => atualizar({ ...atual, orcamento })} />
      ) : null}
      {vista === 'orcamento' ? copia : null}

      {vista === 'movimentos' ? <TodosMovimentos key={pesquisa?.n ?? 0} estado={atual} onMudar={atualizar} textoInicial={pesquisa?.texto} /> : null}

      {vista === 'despesas' ? (
        <AnaliseGastos estado={atual} hoje={hoje}>
          {resumo ? (
            <>
          <Lado estado={atual} dados={resumo.despesas} titulo="Para onde foi o dinheiro" ocupado={ocupado} onClassificar={(id, c) => atualizar(classificar(atual, id, c))} onSugerir={() => void sugerirDeNovo()} />
          <section className="cartao">
            <h3>Nova categoria de despesa</h3>
            <form className="form-lista-curta" onSubmit={criarCategoria}>
              <input name="categoria" autoComplete="off" aria-label="Nome da nova categoria" placeholder="Por exemplo, Saúde…" value={novaCategoria} onChange={(e) => setNovaCategoria(e.target.value)} />
              <button type="submit" className="secundario">Criar</button>
            </form>
          </section>
            </>
          ) : null}
        </AnaliseGastos>
      ) : null}

      {vista === 'entradas' && resumo ? (
        <Lado estado={atual} dados={resumo.entradas} titulo="De onde veio o dinheiro" ocupado={ocupado} onClassificar={(id, c) => atualizar(classificar(atual, id, c))} onSugerir={() => void sugerirDeNovo()} />
      ) : null}

      {vista === 'associacoes' ? (
        <section className="cartao">
          <h3>Comerciante e categoria</h3>
          <p className="detalhe">É o que a app já sabe. Cada novo extrato usa esta lista antes de pedir ajuda ao modelo.</p>
          <div className="acoes">
            <button type="button" className="secundario" disabled={!associacoes.length} onClick={exportar}>Exportar cópia</button>
            <label className="botao-secundario">
              Importar cópia
              <input ref={campoAssociacoes} className="so-leitor" type="file" accept="application/json,.json" onChange={(e) => void importarLista(e)} />
            </label>
          </div>
          {associacoes.length === 0 ? <p className="vazio">Ainda sem associações. Aparecem aqui quando escolheres a categoria de um movimento.</p> : (
            <ul className="lista-linhas">
              {associacoes.map((a) => (
                <li key={a.regra} className="movimento">
                  <div className="item-nome">
                    <span>{a.nome}</span>
                    <small>{a.tipo === 'entrada' ? 'Entrada' : 'Despesa'} · {a.movimentos} {a.movimentos === 1 ? 'movimento' : 'movimentos'}</small>
                  </div>
                  <select aria-label={`Categoria associada a ${a.nome}`} value={a.categoria} onChange={(e) => atualizar(alterarAssociacao(atual, a.regra, e.target.value))}>
                    {categoriasDe(atual, a.tipo).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button type="button" className="remover" aria-label={`Apagar associação de ${a.nome}`} onClick={() => atualizar(removerAssociacao(atual, a.regra))}>×</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  )
}
