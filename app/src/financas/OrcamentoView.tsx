import { lerNumero } from './lerNumero'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { abrirExterno, lerCambio, lerCotacao, lerHistoricoAcao } from '../lib/sistema'
import { ESTIMATIVA_INICIAL } from './certificados'
import { retornosDaMedia } from './cenarios'
import { lerHistoricos, mediaDaCarteira } from './historicoAcoes'
import { HistoricoAcoesTabela } from './HistoricoAcoesTabela'
import { buscarCotacoes, precisamCotacao } from './cotacoes'
import { EstimativaInvestimentos } from './EstimativaInvestimentos'
import { Seccao } from './Seccao'
import {
  estadoInvestimentos,
  registarCarteira,
  ritmoDoObjetivo,
  estadoObjetivos,
  evolucao,
  adicionarParcela,
  alvoDe,
  comParcelas,
  manterDaApp,
  fixarGuardado,
  importarBudget,
  investidoPorMes,
  repartir,
  totaisGerais,
  totalDesejos,
  type LinhaValor,
  type Desejo,
  type Investimento,
  type PontoCarteira,
  type MesOrcamento,
  type Objetivo,
  type Orcamento,
} from './orcamento'
import { saldoAtual, type EstadoFinancas } from './movimentos'

const EUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' })
const EUR0 = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const QTD = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 4 })
const euros = (c: number) => EUR.format(c / 100)
const eurosCurto = (c: number) => EUR0.format(c / 100)
const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'short' })
const FORMATO_LONGO = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const dataMes = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1)
const nomeMes = (m: string) => `${FORMATO_MES.format(dataMes(m)).replace('.', '')} ${m.slice(2, 4)}`
const PCT = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 })
const pct = (n: number) => `${PCT.format(n)}%`
const dataCurta = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : d)

// Aceita 1500 · 1500,50 · 1.500,50 · 1 500 € · 1500.50

const FORMATO_DIA = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })
const dataLonga = (d: string) => FORMATO_DIA.format(new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))))


// Grava ao sair do campo ou com Enter, se o valor for válido; um valor inválido volta ao anterior.
export function CampoNumero({ rotulo, valor, onMudar }: { rotulo: string; valor: number; onMudar: (n: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      aria-label={rotulo}
      value={texto ?? String(valor).replace('.', ',')}
      onChange={(e) => setTexto(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onBlur={() => {
        const n = texto === null ? null : lerNumero(texto)
        if (n !== null && n !== valor) onMudar(n)
        setTexto(null)
      }}
    />
  )
}

export function RendimentosDespesas({ meses }: { meses: MesOrcamento[] }) {
  const maior = Math.max(1, ...meses.flatMap((m) => [m.entradas, m.despesas]))
  return (
    <figure className="barras-mes">
      <div className="legenda" aria-hidden="true">
        <span><i className="cor-entradas" /> Rendimentos</span>
        <span><i className="cor-despesas" /> Despesas</span>
      </div>
      <div className="barras-area" role="img" aria-label="Rendimentos e despesas por mês. Os valores estão na tabela abaixo.">
        {meses.map((m) => (
          <div className="barras-grupo" key={m.mes} title={`${nomeMes(m.mes)}\nRendimentos: ${euros(m.entradas)}\nDespesas: ${euros(m.despesas)}\nDiferença: ${euros(m.diferenca)}`}>
            <div className="barras-par">
              <i className="cor-entradas" style={{ height: `${(m.entradas / maior) * 100}%` }} />
              <i className="cor-despesas" style={{ height: `${(m.despesas / maior) * 100}%` }} />
            </div>
            <small>{nomeMes(m.mes)}</small>
          </div>
        ))}
      </div>
    </figure>
  )
}

export function EvolucaoCarteira({ pontos }: { pontos: PontoCarteira[] }) {
  if (pontos.length < 2) return <p className="detalhe">O gráfico da evolução aparece a partir do segundo dia com cotações.</p>
  const L = 640
  const A = 140
  const M = 6
  const valores = pontos.map((p) => p.carteira)
  const min = Math.min(...valores)
  const max = Math.max(...valores)
  const x = (i: number) => M + (i / (pontos.length - 1)) * (L - 2 * M)
  const y = (v: number) => (max === min ? A / 2 : M + (1 - (v - min) / (max - min)) * (A - 2 * M))
  const primeiro = pontos[0]
  const ultimo = pontos[pontos.length - 1]
  const dif = ultimo.carteira - primeiro.carteira
  return (
    <figure className="evolucao-carteira">
      <figcaption>Carteira desde {dataCurta(primeiro.data)}: {euros(ultimo.carteira)} ({dif >= 0 ? '+' : '−'}{euros(Math.abs(dif))})</figcaption>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Evolução da carteira, de ${euros(primeiro.carteira)} a ${euros(ultimo.carteira)}`}>
        <polyline className="linha-carteira" points={pontos.map((p, i) => `${x(i)},${y(p.carteira)}`).join(' ')} />
        {pontos.map((p, i) => <circle key={p.data} className="ponto-carteira" cx={x(i)} cy={y(p.carteira)} r={pontos.length > 60 ? 4 : 8}><title>{`${dataCurta(p.data)}: ${euros(p.carteira)}`}</title></circle>)}
      </svg>
      <div className="evolucao-limites"><small>Mínimo {euros(min)}</small><small>Máximo {euros(max)}</small></div>
    </figure>
  )
}

export function CampoTexto({ rotulo, valor, onMudar }: { rotulo: string; valor: string; onMudar: (s: string) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  return (
    <input
      autoComplete="off"
      aria-label={rotulo}
      value={texto ?? valor}
      onChange={(e) => setTexto(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onBlur={() => {
        const limpo = (texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
        if (texto !== null && limpo && limpo !== valor) onMudar(limpo)
        setTexto(null)
      }}
    />
  )
}

type VistaGrelha = 'noMes' | 'acumulado' | 'falta' | 'pct'
const VISTAS: { id: VistaGrelha; nome: string }[] = [
  { id: 'noMes', nome: 'Guardado no mês' },
  { id: 'acumulado', nome: 'Acumulado' },
  { id: 'falta', nome: 'Em falta' },
  { id: 'pct', nome: '% do mês' },
]

type VistaCompras = 'qtd' | 'pct' | 'valor'
const VISTAS_COMPRAS: { id: VistaCompras; nome: string }[] = [
  { id: 'qtd', nome: 'Quantidade' },
  { id: 'pct', nome: '% do mês' },
  { id: 'valor', nome: 'Valor' },
]

type Props = {
  estado: EstadoFinancas
  orc: Orcamento
  hoje: string
  onMudar: (o: Orcamento) => void
  // 'tudo' é o separador Orçamento; as outras duas são as páginas do menu lateral
  parte?: 'tudo' | 'objetivos' | 'investimentos'
}

const comSinal = (c: number) => `${c >= 0 ? '+' : '−'}${euros(Math.abs(c))}`
const ganhoTexto = (c: number, p: number) => `${comSinal(c)} (${p >= 0 ? '+' : '−'}${pct(Math.abs(p))})`

const cotacaoTexto = (v: number) => v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const cambioTexto = (c: number) => c.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 4 })

const dataCurtaMes = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`

function LinhasObjetivo({ o, onMudar }: { o: Objetivo; onMudar: (novo: Objetivo) => void }) {
  const [nome, setNome] = useState('')
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  const parcelas = o.parcelas ?? []

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const limpo = nome.replace(/\s+/g, ' ').trim()
    const v = lerNumero(valor)
    if (!limpo) { setErro('Escreve o nome da linha.'); return }
    if (v === null) { setErro('Escreve o valor da linha.'); return }
    setErro('')
    onMudar(adicionarParcela(o, limpo, Math.round(v * 100), () => crypto.randomUUID()))
    setNome('')
    setValor('')
  }

  const mudar = (id: string, p: Partial<LinhaValor>) => onMudar(comParcelas(o, parcelas.map((x) => (x.id === id ? { ...x, ...p } : x))))

  return (
    <section className="cartao linhas-cartao" aria-label={`Linhas de ${o.nome}`}>
      <div className="momento-topo">
        <h3>{o.nome}</h3>
        <strong>{euros(alvoDe(o))}{parcelas.length ? null : <small> · sem linhas</small>}</strong>
      </div>
      {parcelas.length ? (
        <ul className="linhas-objetivo">
          {parcelas.map((p) => (
            <li key={p.id}>
              {(
                <>
                  <CampoTexto rotulo={`Nome da linha ${p.nome} de ${o.nome}`} valor={p.nome} onMudar={(n) => mudar(p.id, { nome: n })} />
                  <CampoNumero rotulo={`Valor de ${p.nome} em ${o.nome}`} valor={p.valor / 100} onMudar={(n) => mudar(p.id, { valor: Math.round(n * 100) })} />
                  <button type="button" className="remover" aria-label={`Apagar linha ${p.nome} de ${o.nome}`} onClick={() => onMudar(comParcelas(o, parcelas.filter((x) => x.id !== p.id)))}>×</button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {(
        <form className="linhas-objetivo-nova" onSubmit={adicionar}>
          <input autoComplete="off" maxLength={60} aria-label={`Nova linha de ${o.nome}`} placeholder="Nova linha…" value={nome} onChange={(e) => setNome(e.target.value)} />
          <input inputMode="decimal" autoComplete="off" aria-label={`Valor da nova linha de ${o.nome}`} placeholder="€" value={valor} onChange={(e) => setValor(e.target.value)} />
          <button type="submit" className="secundario">Adicionar</button>
        </form>
      )}
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
    </section>
  )
}

// A aba Linhas: cada objetivo com as suas linhas, sempre editáveis
export function LinhasObjetivos({ orc, onMudar }: { orc: Orcamento; onMudar: (o: Orcamento) => void }) {
  if (!orc.objetivos.length) return <p className="vazio">Ainda não há objetivos. Cria-os na aba Objetivos.</p>
  return (
    <>
      <p className="detalhe">Divide cada objetivo em linhas. O valor do objetivo passa a ser a soma delas.</p>
      <div className="grelha-emprestimos">
        {orc.objetivos.map((o) => (
          <LinhasObjetivo key={o.id} o={o} onMudar={(novo) => onMudar({ ...orc, objetivos: orc.objetivos.map((x) => (x.id === o.id ? novo : x)) })} />
        ))}
      </div>
    </>
  )
}

function origemDoPreco(i: Investimento): string {
  const o = i.precoOrigem
  if (!o) return `Preço de ${dataCurta(i.precoData)}`
  const valor = cotacaoTexto(o.valor)
  const cambio = o.cambio ? `, câmbio ${cambioTexto(o.cambio)}` : ''
  return `${i.simbolo ?? i.ticker}: ${valor} ${o.moeda}${cambio}, ${dataCurta(i.precoData)}`
}

export function OrcamentoView({ estado, orc, hoje, onMudar, parte = 'tudo' }: Props) {
  const verResumo = parte === 'tudo'
  const verObjetivos = parte === 'tudo' || parte === 'objetivos'
  const verInvestimentos = parte === 'tudo' || parte === 'investimentos'
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [novoDesejo, setNovoDesejo] = useState({ oque: '', valor: '' })
  const [novoObjetivo, setNovoObjetivo] = useState('')
  const [novoInv, setNovoInv] = useState('')
  const [compra, setCompra] = useState<Record<string, string>>({})
  const [vistaGrelha, setVistaGrelha] = useState<VistaGrelha>('acumulado')
  const [editarObjetivos, setEditarObjetivos] = useState(parte === 'objetivos')
  const [editarInvestimentos, setEditarInvestimentos] = useState(parte === 'investimentos')
  const [aInvestir, setAInvestir] = useState('')
  const [antesDeImportar, setAntesDeImportar] = useState<Orcamento | null>(null)
  const [vistaCompras, setVistaCompras] = useState<VistaCompras>('qtd')
  const [cotacoes, setCotacoes] = useState('')
  const [aLerCotacoes, setALerCotacoes] = useState(false)
  const [aLerHistorico, setALerHistorico] = useState(false)
  const [estadoHistorico, setEstadoHistorico] = useState('')
  const historicoTentado = useRef('')

  async function atualizarHistorico() {
    const lista = orcAtual.current.investimentos.filter((i) => i.ticker.trim())
    if (!lista.length) return
    setALerHistorico(true)
    setEstadoHistorico('A ler o histórico…')
    const { porTicker, falhas } = await lerHistoricos(lista, lerHistoricoAcao)
    if (!montado.current) return
    if (Object.keys(porTicker).length) {
      const antes = orcAtual.current.historicoAcoes?.porTicker ?? {}
      onMudar({ ...orcAtual.current, historicoAcoes: { mes: hoje.slice(0, 7), lidoEm: hoje, porTicker: { ...antes, ...porTicker } } })
    }
    setALerHistorico(false)
    setEstadoHistorico(falhas.length ? `Sem histórico: ${falhas.join(', ')}.` : '')
  }
  // o resultado chega mais tarde: aplica-se sobre o que estiver na altura
  const orcAtual = useRef(orc)
  const montado = useRef(true)
  const tentadoEm = useRef('')

  useEffect(() => { orcAtual.current = orc }, [orc])
  useEffect(() => {
    montado.current = true
    return () => { montado.current = false }
  }, [])

  async function atualizarCotacoes(lista: Investimento[]) {
    if (!lista.length) { setCotacoes('As cotações de hoje já estão lidas.'); return }
    setALerCotacoes(true)
    setCotacoes('A ler cotações…')
    const { novos, falhas } = await buscarCotacoes(lista, hoje, { cotacao: lerCotacao, cambio: lerCambio })
    if (!montado.current) return
    if (Object.keys(novos).length) {
      onMudar(registarCarteira({ ...orcAtual.current, investimentos: orcAtual.current.investimentos.map((i) => (novos[i.id] ? { ...i, ...novos[i.id] } : i)) }, hoje))
    }
    setALerCotacoes(false)
    setCotacoes(falhas.length ? `Sem cotação, ficou o preço anterior: ${falhas.join(', ')}.` : 'Cotações atualizadas.')
  }

  // uma vez por mês, na página dos investimentos
  useEffect(() => {
    if (parte !== 'investimentos' || historicoTentado.current === hoje.slice(0, 7) || orc.historicoAcoes?.mes === hoje.slice(0, 7)) return
    if (!orc.investimentos.some((i) => i.ticker.trim())) return
    historicoTentado.current = hoje.slice(0, 7)
    void atualizarHistorico()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parte, hoje, orc.investimentos, orc.historicoAcoes?.mes])

  // uma vez por dia, quando se abrem os investimentos
  useEffect(() => {
    if (!verInvestimentos || tentadoEm.current === hoje) return
    const lista = precisamCotacao(orc.investimentos, hoje)
    if (!lista.length) return
    tentadoEm.current = hoje
    void atualizarCotacoes(lista)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verInvestimentos, hoje, orc.investimentos])

  const meses = evolucao(estado, orc)
  const objetivos = estadoObjetivos(orc, meses)
  const saldo = saldoAtual(estado)
  const inv = estadoInvestimentos(orc)
  const mediaHistorica = mediaDaCarteira(inv.linhas, orc.historicoAcoes)
  const comCambio = orc.investimentos.find((i) => i.precoOrigem?.cambio)
  const totais = totaisGerais(orc, meses)
  const somaPct = orc.objetivos.reduce((s, o) => s + o.pct, 0)
  const somaInv = orc.investimentos.reduce((s, i) => s + i.pctObjetivo, 0)
  const temDados = orc.objetivos.length + orc.investimentos.length + orc.cobrancas.length + orc.desejos.length > 0
  const semHistorico = temDados && !orc.historico.length && orc.objetivos.every((o) => !o.meses)
  const alvoTotal = objetivos.reduce((s, o) => s + o.alvo, 0)
  const faltaTotal = objetivos.reduce((s, o) => s + o.falta, 0)
  const ultimoMes = meses[meses.length - 1]
  const naCarteira = inv.linhas.filter((i) => !i.foraDaCarteira)
  const porOrdem = [...naCarteira].sort((a, b) => b.total - a.total)
  const foraCarteira = inv.linhas.filter((i) => i.foraDaCarteira)
  const escalaInv = Math.max(1, ...naCarteira.flatMap((i) => [i.pctAtual, i.pctObjetivo]))
  const compras = investidoPorMes(orc)
  const mesesCompras = compras.map((c) => c.mes)
  const maiorCompra = Math.max(1, ...compras.map((c) => c.valor))
  const maiorDesvio = [...naCarteira].sort((a, b) => Math.abs(b.desvio) - Math.abs(a.desvio))[0]
  const valorRepartir = Math.round((lerNumero(aInvestir) ?? 0) * 100)
  const reparticao = repartir(orc, valorRepartir)

  const mudarObjetivo = (id: string, p: Partial<Objetivo>) => onMudar({ ...orc, objetivos: orc.objetivos.map((o) => (o.id === id ? { ...o, ...p } : o)) })
  const mudarInvestimento = (id: string, p: Partial<Investimento>) => onMudar({ ...orc, investimentos: orc.investimentos.map((i) => (i.id === id ? { ...i, ...p } : i)) })

  async function importar(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErro('')
    setAviso('')
    setAntesDeImportar(null)
    try {
      const r = importarBudget(new Uint8Array(await f.arrayBuffer()), hoje, () => crypto.randomUUID())
      setAntesDeImportar(orc)
      onMudar({ ...manterDaApp(orc, r), pctPoupanca: orc.pctPoupanca, ...(orc.diaInicio ? { diaInicio: orc.diaInicio } : {}) })
      setAviso(`Importei ${r.historico.length} meses, ${r.objetivos.length} objetivos, ${r.investimentos.length} investimentos, ${r.cobrancas.length} cobrança e ${r.desejos.length} desejos. O ficheiro não foi alterado.`)
    } catch (err) {
      setErro(`${err instanceof Error ? err.message : 'Não foi possível ler o ficheiro.'} Nada foi alterado.`)
    }
  }

  function adicionarObjetivo(e: FormEvent) {
    e.preventDefault()
    const nome = novoObjetivo.trim()
    if (!nome) return
    onMudar({ ...orc, objetivos: [...orc.objetivos, { id: crypto.randomUUID(), nome, alvo: 0, pct: 0, inicial: 0 }] })
    setNovoObjetivo('')
  }

  function adicionarInvestimento(e: FormEvent) {
    e.preventDefault()
    const nome = novoInv.trim()
    if (!nome) return
    onMudar({ ...orc, investimentos: [...orc.investimentos, { id: crypto.randomUUID(), nome, ticker: '', pctObjetivo: 0, qtd: 0, preco: 0, precoData: hoje }] })
    setNovoInv('')
  }

  function registarCompra(i: Investimento) {
    const q = lerNumero(compra[i.id] ?? '')
    if (!q) return
    mudarInvestimento(i.id, { qtd: i.qtd + q, compras: [...(i.compras ?? []), { mes: hoje.slice(0, 7), qtd: q, valor: Math.round(q * i.preco) }] })
    setCompra({ ...compra, [i.id]: '' })
  }

  function adicionarDesejo(e: FormEvent) {
    e.preventDefault()
    const oque = novoDesejo.oque.trim()
    if (!oque) return
    const d: Desejo = { id: crypto.randomUUID(), quem: '', oque, site: '', qtd: 1, valor: Math.round((lerNumero(novoDesejo.valor) ?? 0) * 100), prioridade: '' }
    onMudar({ ...orc, desejos: [...orc.desejos, d] })
    setNovoDesejo({ oque: '', valor: '' })
  }

  return (
    <div className="orcamento">
      {verResumo ? <>
      <section className="faixa" aria-label="Totais">
        <div><span>Rendimentos</span><strong>{euros(totais.entradas)}</strong></div>
        <div><span>Despesas</span><strong>{euros(totais.despesas)}</strong></div>
        <div><span>Poupado</span><strong>{euros(totais.poupanca)}</strong></div>
        <div><span>Investido</span><strong className="realce">{euros(totais.investido)}</strong></div>
      </section>

      <div className="orcamento-importar">
        <label className="botao-secundario">
          {temDados ? 'Atualizar com o ficheiro Budget (.xlsx)' : 'Importar o ficheiro Budget (.xlsx)'}
          <input type="file" accept=".xlsx" className="so-leitor" onChange={(e) => void importar(e)} />
        </label>
        <label className="orcamento-pct">Parte da diferença para poupança (%)
          <CampoNumero rotulo="Parte da diferença para poupança" valor={orc.pctPoupanca} onMudar={(n) => onMudar({ ...orc, pctPoupanca: n })} />
        </label>
        <label className="orcamento-pct">Dia em que começa o mês (dia do ordenado)
          <CampoNumero rotulo="Dia em que começa o mês" valor={orc.diaInicio ?? 1} onMudar={(n) => onMudar({ ...orc, diaInicio: Math.min(28, Math.max(1, Math.round(n))) })} />
        </label>
      </div>
      {semHistorico ? <p className="detalhe">Volta a importar o ficheiro Budget para trazer o histórico mês a mês.</p> : null}
      {aviso ? (
        <p role="status" className="detalhe">
          {aviso}{' '}
          {antesDeImportar ? (
            <button
              type="button"
              className="ligacao"
              onClick={() => {
                onMudar(antesDeImportar)
                setAntesDeImportar(null)
                setAviso('Voltou tudo ao que estava antes de importar.')
              }}
            >Anular</button>
          ) : null}
        </p>
      ) : null}
      {erro ? <p role="alert" className="erro">{erro}</p> : null}

      <section className="cartao">
        <h3>Rendimentos e despesas</h3>
        {meses.length === 0 ? <p className="vazio">Importa o Budget ou um extrato para veres a evolução.</p> : (
          <>
            <RendimentosDespesas meses={meses} />
            <div className="tabela-rolar">
              <table className="tabela-orcamento">
                <thead><tr><th scope="col">Mês</th><th scope="col">Rendimentos</th><th scope="col">Despesas</th><th scope="col">Diferença</th><th scope="col">Poupança</th><th scope="col">Origem</th></tr></thead>
                <tbody>
                  {meses.map((m) => (
                    <tr key={m.mes}>
                      <th scope="row">{nomeMes(m.mes)}</th>
                      <td>{euros(m.entradas)}</td>
                      <td>{euros(m.despesas)}</td>
                      <td className={m.diferenca < 0 ? 'erro' : undefined}>{euros(m.diferenca)}</td>
                      <td>{euros(m.poupanca)}</td>
                      <td>{m.origem === 'folha' ? 'Folha' : 'Extrato'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      </> : null}

      {verObjetivos ? <section className="cartao bloco-financas">
        <div className="momento-topo">
          <h3>{parte === 'objetivos' ? 'Resumo' : 'Objetivos'}</h3>
          <button type="button" className="secundario" aria-pressed={editarObjetivos} onClick={() => setEditarObjetivos(!editarObjetivos)}>{editarObjetivos ? 'Concluir edição' : 'Editar objetivos'}</button>
        </div>
        {parte === 'objetivos' && !orc.objetivos.length ? <p className="vazio">Ainda não há objetivos. Adiciona um aqui, ou importa o Budget em Finanças, no separador Orçamento.</p> : null}
        {parte === 'objetivos' ? (
          <label className="orcamento-pct">Parte da diferença para poupança (%)
            <CampoNumero rotulo="Parte da diferença para poupança" valor={orc.pctPoupanca} onMudar={(n) => onMudar({ ...orc, pctPoupanca: n })} />
          </label>
        ) : null}
        <dl className="resumo-bloco">
          <div><dt>Guardado</dt><dd>{euros(totais.poupanca)}</dd></div>
          {saldo ? <>
            <div><dt>Na conta a {dataCurta(saldo.data)}</dt><dd>{euros(saldo.centimos)}</dd></div>
            <div className={saldo.centimos < totais.poupanca ? 'erro' : undefined}><dt>{saldo.centimos < totais.poupanca ? 'Falta na conta' : 'A mais na conta'}</dt><dd>{euros(Math.abs(saldo.centimos - totais.poupanca))}</dd></div>
          </> : null}
          <div><dt>Total dos objetivos</dt><dd>{euros(alvoTotal)}</dd></div>
          <div><dt>Em falta</dt><dd>{euros(faltaTotal)}</dd></div>
          <div><dt>{ultimoMes ? `Poupança de ${nomeMes(ultimoMes.mes)}` : 'Poupança do último mês'}</dt><dd>{euros(ultimoMes?.poupanca ?? 0)}</dd></div>
          <div className={Math.round(somaPct) === 100 || !orc.objetivos.length ? undefined : 'erro'}><dt>Percentagens</dt><dd>{pct(somaPct)}</dd></div>
        </dl>

        <div className="grelha-objetivos">
          {objetivos.map((o) => (
            <article className="ficha-objetivo" key={o.id}>
              <div className="momento-topo">
                <h4>{o.nome}</h4>
                {o.alvo > 0 ? <strong>{Math.round(o.progresso * 100)}%</strong> : null}
              </div>
              <div className="barra" role="progressbar" aria-label={`Progresso de ${o.nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(o.progresso * 100)}><i style={{ width: `${o.progresso * 100}%` }} /></div>
              <p className="valor-objetivo">{euros(o.guardado)} {o.alvo > 0 ? <small>de {euros(o.alvo)}</small> : <small>sem valor definido</small>}</p>
              <dl className="dados-ficha">
                {o.inicio ? <div><dt>Início</dt><dd>{dataLonga(o.inicio)}</dd></div> : null}
                <div><dt>Em falta</dt><dd>{o.alvo === 0 ? '—' : o.falta > 0 ? euros(o.falta) : 'Atingido'}</dd></div>
                <div><dt>No último mês</dt><dd>{euros(o.porMes)}</dd></div>
                <div><dt>Da poupança</dt><dd>{pct(o.pct)}</dd></div>
                {(() => {
                  const ritmo = ritmoDoObjetivo(o, hoje)
                  return ritmo ? <div><dt>{ritmo.meses === 0 ? 'Prazo passou' : `Até ${dataCurtaMes(o.prazo!)}`}</dt><dd>{ritmo.atrasado ? `Atrasado: ${euros(ritmo.porMes)}/mês` : `Em dia: ${euros(ritmo.porMes)}/mês`}</dd></div> : null
                })()}
                <div><dt>Previsão</dt><dd>{o.alvo === 0 ? '—' : o.falta === 0 ? 'Cumprido' : o.previsao ? FORMATO_LONGO.format(dataMes(o.previsao)) : 'Sem ritmo'}</dd></div>
              </dl>
              {editarObjetivos ? (
                <div className="campos-orcamento">
                  <label>Nome<CampoTexto rotulo={`Nome do objetivo ${o.nome}`} valor={o.nome} onMudar={(nome) => mudarObjetivo(o.id, { nome })} /></label>
                  {o.parcelas?.length
                    ? <label>Soma das linhas<input readOnly aria-label={`Objetivo de ${o.nome}, soma das linhas`} value={euros(o.alvo)} /></label>
                    : <label>Objetivo (€)<CampoNumero rotulo={`Objetivo de ${o.nome}`} valor={o.alvo / 100} onMudar={(n) => mudarObjetivo(o.id, { alvo: Math.round(n * 100) })} /></label>}
                  <label>% da poupança<CampoNumero rotulo={`Percentagem de ${o.nome}`} valor={o.pct} onMudar={(n) => mudarObjetivo(o.id, { pct: n })} /></label>
                  <label>Data de início<input type="date" autoComplete="off" aria-label={`Data de início de ${o.nome}`} value={o.inicio ?? ''} onChange={(e) => mudarObjetivo(o.id, { inicio: e.target.value || undefined })} /></label>
                  <label>Prazo<input type="month" autoComplete="off" aria-label={`Prazo de ${o.nome}`} value={o.prazo ?? ''} onChange={(e) => mudarObjetivo(o.id, { prazo: e.target.value || undefined })} /></label>
                  <label>Guardado até agora (€)<CampoNumero rotulo={`Guardado em ${o.nome}`} valor={o.guardado / 100} onMudar={(n) => mudarObjetivo(o.id, fixarGuardado(o, Math.round(n * 100)))} /></label>
                  <button type="button" className="remover" aria-label={`Apagar objetivo ${o.nome}`} onClick={() => onMudar({ ...orc, objetivos: orc.objetivos.filter((x) => x.id !== o.id) })}>×</button>
                </div>
              ) : null}
              {o.parcelas?.length ? <p className="detalhe">Dividido em {o.parcelas.length} {o.parcelas.length === 1 ? 'linha' : 'linhas'}: vê a aba Linhas.</p> : null}
            </article>
          ))}
        </div>

        {editarObjetivos ? (
          <form className="form-lista-curta" onSubmit={adicionarObjetivo}>
            <input name="objetivo" autoComplete="off" aria-label="Novo objetivo" placeholder="Novo objetivo…" value={novoObjetivo} onChange={(e) => setNovoObjetivo(e.target.value)} />
            <button type="submit" className="secundario">Adicionar</button>
          </form>
        ) : null}

        {meses.length && objetivos.length ? (
          <>
            <div className="momento-topo">
              <h4>Mês a mês</h4>
              <div className="navegacao" role="group" aria-label="O que mostrar por mês">
                {VISTAS.map((v) => <button type="button" key={v.id} className="separador" aria-pressed={vistaGrelha === v.id} onClick={() => setVistaGrelha(v.id)}>{v.nome}</button>)}
              </div>
            </div>
            {vistaGrelha === 'noMes' && objetivos.some((o) => o.linhas.some((l) => !l.confirmado && l.sugestao > 0)) ? <p className="detalhe">Só conta o que confirmares. Os valores com «?» são a parte da poupança sugerida para cada objetivo: carrega se a puseste mesmo de lado.</p> : null}
            {editarObjetivos ? <p className="detalhe">Para corrigir um mês, escolhe «Guardado no mês» e escreve o valor na tabela. Grava ao sair do campo ou com Enter. O total guardado acompanha.</p> : null}
            <div className="tabela-rolar">
              <table className="tabela-orcamento tabela-grelha">
                <thead><tr><th scope="col">Objetivo</th>{meses.map((m) => <th scope="col" key={m.mes}>{nomeMes(m.mes)}</th>)}</tr></thead>
                <tbody>
                  {objetivos.map((o) => (
                    <tr key={o.id}>
                      <th scope="row">{o.nome}</th>
                      {o.linhas.map((l) => (
                        <td key={l.mes}>
                          {editarObjetivos && vistaGrelha === 'noMes'
                            ? <CampoNumero rotulo={`${o.nome} em ${nomeMes(l.mes)}`} valor={l.noMes / 100} onMudar={(n) => mudarObjetivo(o.id, { meses: { ...o.meses, [l.mes]: Math.round(n * 100) } })} />
                            : vistaGrelha === 'noMes' && !l.confirmado && l.sugestao > 0
                              ? <button type="button" className="secundario sugestao-mes" title="Ainda não confirmado: carrega se puseste isto de lado" aria-label={`Pôr de lado ${eurosCurto(l.sugestao)} em ${o.nome} em ${nomeMes(l.mes)}`} onClick={() => mudarObjetivo(o.id, { meses: { ...o.meses, [l.mes]: l.sugestao } })}>+{eurosCurto(l.sugestao)}?</button>
                              : vistaGrelha === 'pct' ? pct(l.pct) : eurosCurto(l[vistaGrelha])}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="linha-total">
                    <th scope="row">Total</th>
                    {meses.map((m, i) => {
                      const soma = objetivos.reduce((s, o) => s + o.linhas[i][vistaGrelha], 0)
                      return <td key={m.mes}>{vistaGrelha === 'pct' ? pct(soma) : eurosCurto(soma)}</td>
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section> : null}

      {verInvestimentos ? <section className="cartao bloco-financas">
        <div className="momento-topo">
          <h3>{parte === 'investimentos' ? 'Resumo' : 'Investimentos'}</h3>
          <div className="acoes-linha">
            <button type="button" className="secundario" disabled={aLerCotacoes} onClick={() => void atualizarCotacoes(orc.investimentos.filter((i) => i.ticker.trim()))}>{aLerCotacoes ? 'A ler…' : 'Atualizar cotações'}</button>
            <button type="button" className="secundario" aria-pressed={editarInvestimentos} onClick={() => setEditarInvestimentos(!editarInvestimentos)}>{editarInvestimentos ? 'Concluir edição' : 'Editar investimentos'}</button>
          </div>
        </div>
        {cotacoes ? <p className="detalhe" role="status">{cotacoes}</p> : null}
        {orc.investimentos.length ? <Seccao id="inv-evolucao" titulo="Evolução da carteira"><EvolucaoCarteira pontos={orc.historicoCarteira ?? []} /></Seccao> : null}
        {parte === 'investimentos' ? <Seccao id="inv-estimativa" titulo="Estimativa para o futuro"><EstimativaInvestimentos carteira={inv.carteira} estimativa={orc.estimativa} media={mediaHistorica?.pct} onMudar={(estimativa) => onMudar({ ...orc, estimativa })} /></Seccao> : null}
        {parte === 'investimentos' ? <Seccao id="inv-historico" titulo="Crescimento histórico de cada ação"><HistoricoAcoesTabela tickers={orc.investimentos.filter((i) => i.ticker.trim()).map((i) => i.ticker)} historico={orc.historicoAcoes} media={mediaHistorica} estado={estadoHistorico} aLer={aLerHistorico} onLer={() => void atualizarHistorico()} onUsarMedia={(m) => onMudar({ ...orc, estimativa: { ...(orc.estimativa ?? ESTIMATIVA_INICIAL), retornos: retornosDaMedia(m) } })} /></Seccao> : null}
        {parte === 'investimentos' && !orc.investimentos.length ? <p className="vazio">Ainda não há investimentos. Adiciona um aqui, ou importa o Budget em Finanças, no separador Orçamento.</p> : null}
        <dl className="resumo-bloco">
          <div><dt>Valor total</dt><dd>{euros(inv.total)}</dd></div>
          <div><dt>Carteira</dt><dd>{euros(inv.carteira)}</dd></div>
          {inv.comMedia ? <div><dt>Ganho ou perda{inv.comMedia < orc.investimentos.filter((i) => i.ticker.trim()).length ? ` (${inv.comMedia} com preço médio)` : ''}</dt><dd>{ganhoTexto(inv.ganho, inv.ganhoPct)}</dd></div> : null}
          {comCambio?.precoOrigem?.cambio ? <div><dt>Câmbio do BCE</dt><dd>1 € = {cambioTexto(comCambio.precoOrigem.cambio)} $</dd></div> : null}
          <div><dt>Posições</dt><dd>{naCarteira.length}</dd></div>
          <div><dt>Maior posição</dt><dd>{porOrdem[0] ? `${porOrdem[0].ticker || porOrdem[0].nome} · ${pct(porOrdem[0].pctAtual)}` : '—'}</dd></div>
          <div><dt>Mais longe do objetivo</dt><dd>{maiorDesvio ? `${maiorDesvio.ticker || maiorDesvio.nome} · ${maiorDesvio.desvio >= 0 ? 'faltam' : 'acima'} ${euros(Math.abs(maiorDesvio.desvio))}` : '—'}</dd></div>
          <div className={Math.round(somaInv) === 100 || !orc.investimentos.length ? undefined : 'erro'}><dt>Soma dos objetivos</dt><dd>{pct(somaInv)}</dd></div>
        </dl>

        {editarInvestimentos ? (
          <>
            <ul className="lista-orcamento">
              {orc.investimentos.map((i) => (
                <li key={i.id}>
                  <strong>{i.nome}</strong>
                  <div className="campos-orcamento">
                    <label>Símbolo na bolsa<input autoComplete="off" aria-label={`Símbolo de ${i.nome}`} value={i.ticker} onChange={(e) => mudarInvestimento(i.id, { ticker: e.target.value.toUpperCase(), simbolo: undefined, cotacaoEm: undefined, precoOrigem: undefined })} /></label>
                    <label>Quantidade<CampoNumero rotulo={`Quantidade de ${i.nome}`} valor={i.qtd} onMudar={(n) => mudarInvestimento(i.id, { qtd: n })} /></label>
                    <label>Preço (€, {dataCurta(i.precoData)})<CampoNumero rotulo={`Preço de ${i.nome}`} valor={i.preco / 100} onMudar={(n) => mudarInvestimento(i.id, { preco: Math.round(n * 100), precoData: hoje, precoOrigem: undefined })} /></label>
                    {i.ticker.trim() ? <label>Preço médio (€)<CampoNumero rotulo={`Preço médio de ${i.nome}`} valor={(i.precoMedio ?? 0) / 100} onMudar={(n) => mudarInvestimento(i.id, { precoMedio: n > 0 ? Math.round(n * 100) : undefined })} /></label> : null}
                    {i.foraDaCarteira ? null : <label>% objetivo<CampoNumero rotulo={`Percentagem objetivo de ${i.nome}`} valor={i.pctObjetivo} onMudar={(n) => mudarInvestimento(i.id, { pctObjetivo: n })} /></label>}
                    <label>Comprei este mês
                      <span className="form-lista-curta">
                        <input inputMode="decimal" autoComplete="off" aria-label={`Quantidade comprada de ${i.nome}`} value={compra[i.id] ?? ''} onChange={(e) => setCompra({ ...compra, [i.id]: e.target.value })} />
                        <button type="button" className="secundario" onClick={() => registarCompra(i)}>Somar</button>
                      </span>
                    </label>
                    <button type="button" className="remover" aria-label={`Apagar investimento ${i.nome}`} onClick={() => onMudar({ ...orc, investimentos: orc.investimentos.filter((x) => x.id !== i.id) })}>×</button>
                  </div>
                </li>
              ))}
            </ul>
            <form className="form-lista-curta" onSubmit={adicionarInvestimento}>
              <input name="investimento" autoComplete="off" aria-label="Novo investimento" placeholder="Novo investimento…" value={novoInv} onChange={(e) => setNovoInv(e.target.value)} />
              <button type="submit" className="secundario">Adicionar</button>
            </form>
          </>
        ) : null}

        {inv.linhas.length ? (
          <>
            <Seccao id="inv-reparticao" titulo="Repartição atual e objetivo">
            <div className="legenda" aria-hidden="true"><span><i className="cor-entradas" /> Atual</span><span><i className="marca-objetivo" /> Objetivo</span></div>
            <ul className="comparacao-inv">
              {porOrdem.map((i) => (
                <li key={i.id} title={`${i.nome}: ${pct(i.pctAtual)} atual, ${pct(i.pctObjetivo)} objetivo`}>
                  <span className="comparacao-nome">{i.ticker || i.nome}</span>
                  <span className="comparacao-faixa" aria-hidden="true">
                    <i className="cor-entradas" style={{ width: `${(i.pctAtual / escalaInv) * 100}%` }} />
                    <b className="marca-objetivo" style={{ left: `${(i.pctObjetivo / escalaInv) * 100}%` }} />
                  </span>
                  <span className="comparacao-valor">{pct(i.pctAtual)} <small>de {pct(i.pctObjetivo)}</small></span>
                </li>
              ))}
            </ul>
            </Seccao>

            <Seccao id="inv-posicoes" titulo="Posições">
            <div className="tabela-rolar">
              <table className="tabela-orcamento">
                <thead><tr><th scope="col">Investimento</th><th scope="col">Quantidade</th><th scope="col">Preço</th><th scope="col">Preço médio</th><th scope="col">Valor</th><th scope="col">Ganho ou perda</th><th scope="col">% atual</th><th scope="col">% objetivo</th><th scope="col">Até ao objetivo</th></tr></thead>
                <tbody>
                  {porOrdem.map((i) => (
                    <tr key={i.id}>
                      <th scope="row">{i.nome}{i.ticker ? <small> {i.ticker}</small> : null}</th>
                      <td>{QTD.format(i.qtd)}</td>
                      <td title={origemDoPreco(i)}>{euros(i.preco)}{i.precoOrigem?.moeda === 'USD' ? <small> {cotacaoTexto(i.precoOrigem.valor)} $</small> : null}</td>
                      <td>{i.precoMedio ? euros(i.precoMedio) : '—'}</td>
                      <td>{euros(i.total)}</td>
                      <td>{i.ganho === undefined ? '—' : ganhoTexto(i.ganho, i.ganhoPct ?? 0)}</td>
                      <td>{pct(i.pctAtual)}</td>
                      <td>{pct(i.pctObjetivo)}</td>
                      <td>{i.desvio >= 0 ? `+${euros(i.desvio)}` : `−${euros(-i.desvio)}`}</td>
                    </tr>
                  ))}
                  <tr className="linha-total"><th scope="row">Carteira</th><td /><td /><td /><td>{euros(inv.carteira)}</td><td /><td /><td>{pct(somaInv)}</td><td /></tr>
                  {foraCarteira.map((i) => (
                    <tr key={i.id}>
                      <th scope="row">{i.nome}</th>
                      <td>{QTD.format(i.qtd)}</td>
                      <td title={`Preço de ${dataCurta(i.precoData)}`}>{euros(i.preco)}</td>
                      <td>—</td>
                      <td>{euros(i.total)}</td>
                      <td>—</td><td>—</td><td>—</td><td>—</td>
                    </tr>
                  ))}
                  {foraCarteira.length ? <tr className="linha-total"><th scope="row">Total</th><td /><td /><td /><td>{euros(inv.total)}</td><td /><td /><td /><td /></tr> : null}
                </tbody>
              </table>
            </div>
            <p className="detalhe">Com símbolo, o preço vem do Google Finance uma vez por dia, com atraso possível, e os dólares passam a euros ao câmbio do BCE, que sai uma vez por dia e pode diferir do da tua corretora. Sem símbolo, fica o preço que escreveres. Passa o rato sobre o preço para ver a origem. O ganho ou perda compara o preço de hoje com o preço médio que indicaste, sem contar dividendos nem comissões.</p>
            </Seccao>
          </>
        ) : null}

        {compras.length ? (
          <Seccao id="inv-compras" titulo="Compras por mês">
            <div className="barras-area barras-simples" role="img" aria-label="Valor das compras por mês. Os valores estão na tabela abaixo.">
              {compras.map((c) => (
                <div className="barras-grupo" key={c.mes} title={`${nomeMes(c.mes)}: ${euros(c.valor)}`}>
                  <div className="barras-par"><i className="cor-entradas" style={{ height: `${(c.valor / maiorCompra) * 100}%` }} /></div>
                  <small>{nomeMes(c.mes)}</small>
                </div>
              ))}
            </div>
            <div className="navegacao" role="group" aria-label="O que mostrar nas compras">
              {VISTAS_COMPRAS.map((v) => <button type="button" key={v.id} className="separador" aria-pressed={vistaCompras === v.id} onClick={() => setVistaCompras(v.id)}>{v.nome}</button>)}
            </div>
            <div className="tabela-rolar">
              <table className="tabela-orcamento tabela-grelha">
                <thead><tr><th scope="col">Investimento</th>{mesesCompras.map((m) => <th scope="col" key={m}>{nomeMes(m)}</th>)}</tr></thead>
                <tbody>
                  {orc.investimentos.filter((i) => i.compras?.length).map((i) => (
                    <tr key={i.id}>
                      <th scope="row">{i.ticker || i.nome}</th>
                      {mesesCompras.map((m) => {
                        const doMes = (i.compras ?? []).filter((c) => c.mes === m)
                        const q = doMes.reduce((s, c) => s + c.qtd, 0)
                        const v = doMes.reduce((s, c) => s + c.valor, 0)
                        const totalMes = compras.find((c) => c.mes === m)?.valor ?? 0
                        if (!q) return <td key={m}>—</td>
                        return <td key={m}>{vistaCompras === 'qtd' ? QTD.format(q) : vistaCompras === 'valor' ? euros(v) : pct(totalMes ? (v / totalMes) * 100 : 0)}</td>
                      })}
                    </tr>
                  ))}
                  <tr className="linha-total"><th scope="row">Valor</th>{compras.map((c) => <td key={c.mes}>{eurosCurto(c.valor)}</td>)}</tr>
                </tbody>
              </table>
            </div>
            <p className="detalhe">O valor por mês usa o preço guardado para esse investimento, como na folha, e não o preço pago na altura.</p>
          </Seccao>
        ) : null}

        {inv.linhas.length ? (
          <Seccao id="inv-repartir" titulo="Repartir um valor">
          <div className="repartir">
            <label className="orcamento-pct">Valor a repartir (€)
              <input inputMode="decimal" autoComplete="off" aria-label="Valor a repartir" value={aInvestir} onChange={(e) => setAInvestir(e.target.value)} />
            </label>
            {reparticao.length ? (
              <ul className="itens">
                {reparticao.map((r) => <li key={r.id}><span className="item-nome">{r.nome}</span><small>{euros(r.valor)}{r.qtd ? ` · ${QTD.format(r.qtd)} un.` : ''}</small></li>)}
              </ul>
            ) : null}
            <small className="detalhe">Só faz contas com as percentagens que definiste. Não é uma recomendação de investimento.</small>
          </div>
          </Seccao>
        ) : null}

      </section> : null}

      {verResumo ? <>
      <section className="cartao">
        <div className="momento-topo">
          <h3>Desejos para projetos</h3>
          <small>Total {euros(totalDesejos(orc.desejos))}</small>
        </div>
        <ul className="itens">
          {orc.desejos.map((d) => (
            <li key={d.id}>
              <span className="item-nome">
                {d.qtd > 1 ? <span className="quantidade">{d.qtd} ×</span> : null} {d.oque}
              </span>
              <small>{[d.quem, d.prioridade, euros(d.qtd * d.valor)].filter(Boolean).join(' · ')}</small>
              {/^https:\/\//.test(d.site) ? <button type="button" className="ligacao" onClick={() => void abrirExterno(d.site)}>Abrir</button> : null}
              <button type="button" className="remover" aria-label={`Apagar desejo ${d.oque}`} onClick={() => onMudar({ ...orc, desejos: orc.desejos.filter((x) => x.id !== d.id) })}>×</button>
            </li>
          ))}
        </ul>
        <form className="form-lista-curta form-desejo" onSubmit={adicionarDesejo}>
          <input name="desejo" autoComplete="off" aria-label="Novo desejo" placeholder="O que queres…" value={novoDesejo.oque} onChange={(e) => setNovoDesejo({ ...novoDesejo, oque: e.target.value })} />
          <input name="valor-desejo" inputMode="decimal" autoComplete="off" aria-label="Valor do desejo" placeholder="€" value={novoDesejo.valor} onChange={(e) => setNovoDesejo({ ...novoDesejo, valor: e.target.value })} />
          <button type="submit" className="secundario">Adicionar</button>
        </form>
      </section>
      </> : null}
    </div>
  )
}
