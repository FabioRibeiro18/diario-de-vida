import type { Estimativa } from '../ia/ia'
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { formatarData } from '../dados/resumoDia'
import { ApagaoPainel } from './ApagaoPainel'
import { PrendasPainel } from './PrendasPainel'
import { DespensaPainel } from './DespensaPainel'
import { EmentaPainel } from './EmentaPainel'
import { EvitarPainel } from './EvitarPainel'
import { nomesEvitar } from './ementa'
import { folhaDeProdutos, lerProdutosDeFicheiro } from './excel'
import type { ApiPartilha } from './listaSupabase'
import { IrAsCompras } from './IrAsCompras'
import { LojasPainel } from './LojasPainel'
import { PartilhaPainel } from './PartilhaPainel'
import { partesCasa, type ParteCasa } from './partesCasa'
import type { PedirIa } from '../ia/ia'
import {
  CATEGORIAS,
  adicionarItem,
  alternarItem,
  definirLink,
  formatarEuros,
  importarLinhas,
  importarProdutos,
  lerTextoLista,
  lerValor,
  limparComprados,
  lojasAtivas,
  mesDe,
  nomeDaLoja,
  normalizar,
  produtosConhecidos,
  produtosHabituais,
  registarCompra,
  removerCompra,
  removerItem,
  repor,
  textoDaLista,
  trazerDoMesAnterior,
  type ItemDespensa,
  type Lista,
  type ListaStore,
  type Mes,
} from './lista'
import { comHistorico, estimarPrecos, guardarLidos, guardarPrecos, lerEmFalta, lerLidos, lerPrecos, lerProduto, notaDoPreco, validarLink, type PrecoLido } from './precos'

import { FILTRO_VAZIO, FiltroProdutos, filtroAtivo, passaFiltro } from './FiltroProdutos'
import { jaProcurouHoje, marcarProcura, procurarPrecos, type ClaudeLocal } from './claudePrecos'
import { ProcurarClaude } from './ProcurarClaude'

const FORMATO = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })

type Props = {
  store: ListaStore
  hoje: string
  copiar: (texto: string) => Promise<void>
  guardarFicheiro: (nome: string, conteudo: string, tipo?: string) => void
  uid: string
  armazem: { getItem(k: string): string | null; setItem(k: string, v: string): void }
  pedirLocal: PedirIa
  lerPagina: (url: string) => Promise<string>
  partilha?: ApiPartilha
  /** Parte aberta, quando é a app a controlá-la (submenu lateral). */
  painel?: ParteCasa
  onPainel?: (p: ParteCasa) => void
  /** Conteúdo da parte Receitas; sem ele, a parte não aparece. */
  /** Recebe os ingredientes a evitar, para assinalar as receitas que os têm. */
  receitas?: ReactNode | ((evitar: string[]) => ReactNode)
  /** Receitas da aba Receitas, para a Ementa sugerir e saber os ingredientes. */
  listarReceitas?: () => Promise<{ nome: string; ingredientes: string }[]>
  calcularKcal?: (nome: string) => Promise<Estimativa>
  /** Plano Apagão ativado nas definições. */
  apagao?: boolean
  prendas?: boolean
  /** Claude Code deste computador, só quando a conta o ligou nas definições. */
  claude?: ClaudeLocal | null
}

// Em destaque antes do nome: um número simples lê-se como "2 ×", o resto (1 kg) fica como foi escrito.
function Quantidade({ qty }: { qty: string }) {
  if (!qty) return null
  return <span className="quantidade">{/^\d+$/.test(qty) ? `${qty} ×` : qty}</span>
}

function textoLido(l: PrecoLido): string {
  const [, m, d] = l.data.split('-')
  const quando = `${Number(d)}/${Number(m)}`
  if (l.centimos === null) return `Preço não encontrado · ${quando}`
  const nota = notaDoPreco(l, formatarEuros)
  return `${formatarEuros(l.centimos)} · ${l.origem === 'manual' ? 'escrito por ti' : l.loja} · ${quando}${nota ? ` · ${nota}` : ''}`
}

function FormPreco({ nome, link, onLink, onLerAgora, onManual }: {
  nome: string
  link: string
  onLink: (link: string) => void
  onLerAgora: (link: string) => Promise<boolean>
  onManual: (centimos: number) => void
}) {
  const [endereco, setEndereco] = useState(link)
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  const [estado, setEstado] = useState('')

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!endereco.trim()) {
      onLink('')
      setErro('')
      setEstado('Link retirado.')
      return
    }
    const r = validarLink(endereco)
    if ('erro' in r) {
      setErro(r.erro)
      return
    }
    setErro('')
    setEstado('A ler o preço…')
    const lido = await onLerAgora(r.link)
    onLink(r.link)
    setEstado(lido ? 'Preço lido.' : 'Não encontrei o preço nesta página.')
  }

  function escrever(e: FormEvent) {
    e.preventDefault()
    const c = lerValor(valor)
    if (c === null) {
      setErro('Escreve o preço, por exemplo 1,50.')
      return
    }
    setErro('')
    setValor('')
    onManual(c)
  }

  return (
    <div className="form-preco">
      <form className="form-lista-curta" onSubmit={(e) => void guardar(e)}>
        <input name="link" type="url" autoComplete="off" aria-label={`Link de ${nome}`} placeholder="https://… página do produto na loja" value={endereco} onChange={(e) => setEndereco(e.target.value)} />
        <button type="submit" className="secundario">Guardar e ler</button>
      </form>
      <form className="form-lista-curta" onSubmit={escrever}>
        <input name="preco" inputMode="decimal" autoComplete="off" aria-label={`Preço de ${nome}`} placeholder="Ou escreve o preço" value={valor} onChange={(e) => setValor(e.target.value)} />
        <button type="submit" className="secundario">Guardar preço</button>
      </form>
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      <small role="status">{estado}</small>
    </div>
  )
}
// `lista` e `lidos` são para o que mexe em tudo, como carregar uma folha
type Desfazer = { texto: string; chave: string; mes: Mes; despensa?: ItemDespensa[]; lista?: Lista; lidos?: Record<string, PrecoLido> }

function novo() {
  return { id: crypto.randomUUID(), agora: Date.now() }
}

function chaveDe(ano: number, mes: number) {
  return `${ano}-${String(mes + 1).padStart(2, '0')}`
}

function FormCompra({ chave, hoje, temComprados, lojas, onRegistar }: {
  lojas: { id: string; nome: string }[]
  chave: string
  hoje: string
  temComprados: boolean
  onRegistar: (d: { date: string; amount: number; store: string; note: string; removerComprados: boolean }) => void
}) {
  const [valor, setValor] = useState('')
  const [data, setData] = useState(hoje.startsWith(chave) ? hoje : `${chave}-01`)
  const [loja, setLoja] = useState('normal')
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
          <option value="normal">Sem indicar</option>
          {lojas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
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

export function ComprasPage({ store, hoje, copiar, guardarFicheiro, uid, armazem, pedirLocal, lerPagina, partilha, painel: painelExterno, onPainel, receitas, listarReceitas, calcularKcal, apagao = false, prendas = false, claude = null }: Props) {
  useSyncExternalStore(store.subscrever, store.versao)
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)))
  const [mesN, setMesN] = useState(Number(hoje.slice(5, 7)) - 1)
  const [nome, setNome] = useState('')
  const [qty, setQty] = useState('')
  const [cat, setCat] = useState('auto')
  const [loja, setLoja] = useState('')
  const [aImportar, setAImportar] = useState(false)
  const [textoImportar, setTextoImportar] = useState('')
  const [precos, setPrecos] = useState(() => lerPrecos(armazem, uid))
  const aEstimar = useRef(false)
  const [lidos, setLidos] = useState(() => lerLidos(armazem, uid))
  const [aEditarPreco, setAEditarPreco] = useState<string | null>(null)
  const [filtro, setFiltro] = useState(FILTRO_VAZIO)
  const aLerPaginas = useRef(false)
  const lidosAtuais = useRef(lidos)
  const [aviso, setAviso] = useState('')
  const [aComprar, setAComprar] = useState(false)
  const [painelInterno, setPainelInterno] = useState<ParteCasa>('lista')
  const painel = painelExterno ?? painelInterno
  const setPainel = (p: ParteCasa) => (onPainel ? onPainel(p) : setPainelInterno(p))
  const [desfazer, setDesfazer] = useState<Desfazer | null>(null)
  const campoNome = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void store.carregar()
    const voltou = () => void store.carregar()
    window.addEventListener('online', voltou)
    return () => window.removeEventListener('online', voltou)
  }, [store])

  const mesAtual = hoje.slice(0, 7)
  const lista = store.obter()
  const conhecidos = produtosConhecidos(lista)
  const haProdutos = conhecidos.length > 0

  // uma vez por mês, em segundo plano e só com o modelo local; se falhar, tenta quando a página voltar a abrir
  useEffect(() => {
    if (precos.mes === mesAtual || !haProdutos || aEstimar.current) return
    aEstimar.current = true
    estimarPrecos(produtosConhecidos(store.obter()), mesAtual, pedirLocal).then((p) => {
      guardarPrecos(armazem, uid, p)
      setPrecos(p)
    }).catch(() => {
      // sem modelo local, a lista funciona na mesma
    }).finally(() => {
      aEstimar.current = false
    })
  }, [precos.mes, mesAtual, haProdutos, store, pedirLocal, armazem, uid])

  function gravarLido(nomeProduto: string, preco: PrecoLido) {
    const k = normalizar(nomeProduto)
    const lojaDoProduto = produtosConhecidos(store.obter()).find((p) => normalizar(p.name) === k)?.store ?? ''
    const novos = { ...lidosAtuais.current, [k]: comHistorico(lidosAtuais.current[k], preco, lojaDoProduto) }
    lidosAtuais.current = novos
    guardarLidos(armazem, uid, novos)
    setLidos(novos)
  }

  // uma vez por mês, para os produtos com link; uma falha fica assinalada em vez de um preço inventado
  const comLink = conhecidos.flatMap((p) => (p.link ? [{ nome: p.name, link: p.link }] : []))
  const chaveLinks = JSON.stringify(comLink)
  useEffect(() => {
    if (aLerPaginas.current) return
    aLerPaginas.current = true
    void lerEmFalta(JSON.parse(chaveLinks), lidosAtuais.current, mesAtual, hoje, lerPagina, pedirLocal, (nomeProduto, preco) => {
      const k = normalizar(nomeProduto)
      const novos = { ...lidosAtuais.current, [k]: comHistorico(lidosAtuais.current[k], preco) }
      lidosAtuais.current = novos
      guardarLidos(armazem, uid, novos)
      setLidos(novos)
    }).finally(() => {
      aLerPaginas.current = false
    })
  }, [chaveLinks, mesAtual, hoje, lerPagina, pedirLocal, armazem, uid])

  const chave = chaveDe(ano, mesN)
  const mes = mesDe(lista, chave)
  const titulo = FORMATO.format(new Date(ano, mesN, 1))
  const pendentes = mes.items.filter((x) => !x.done)
  const comprados = mes.items.filter((x) => x.done)
  const filtrando = filtroAtivo(filtro)
  const pendentesVistos = filtrando ? pendentes.filter((x) => passaFiltro(filtro, x.name, x.cat, x.store ?? '')) : pendentes
  const total = mes.buys.reduce((s, b) => s + b.amount, 0)
  const habituais = produtosHabituais(lista, chave)
  const lojas = [...new Set([...lojasAtivas(lista).map((l) => l.nome), ...conhecidos.map((p) => p.store).filter(Boolean)])]
  const lidoDe = (nomeProduto: string): PrecoLido | undefined => lidos[normalizar(nomeProduto)]
  // um preço lido ou escrito vale mais do que a estimativa do modelo
  const precoDe = (nomeProduto: string) => lidoDe(nomeProduto)?.centimos ?? precos.porProduto[normalizar(nomeProduto)]
  const textoPreco = (nomeProduto: string) => {
    const l = lidoDe(nomeProduto)
    if (l) return textoLido(l)
    const e = precos.porProduto[normalizar(nomeProduto)]
    return e ? `≈ ${formatarEuros(e)}` : ''
  }
  const naDespensa = new Set((lista.despensa ?? []).map((x) => normalizar(x.name)))
  const formPreco = (nomeProduto: string) => (
    <FormPreco
      nome={nomeProduto}
      link={conhecidos.find((p) => normalizar(p.name) === normalizar(nomeProduto))?.link ?? ''}
      onLink={(link) => store.alterar((l) => definirLink(l, nomeProduto, link))}
      onLerAgora={async (link) => {
        const preco = await lerProduto({ nome: nomeProduto, link }, mesAtual, hoje, lerPagina, pedirLocal)
        if (preco) gravarLido(nomeProduto, preco)
        return !!preco && preco.centimos !== null
      }}
      onManual={(centimos) => gravarLido(nomeProduto, { centimos, origem: 'manual', loja: '', data: hoje, mes: mesAtual })}
    />
  )
  const estimativa = pendentes.reduce((s, x) => s + (precoDe(x.name) ?? 0), 0)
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
    setDesfazer({ texto, chave, mes, despensa: lista.despensa })
    setAviso('')
    alteracao()
  }

  // A despensa trabalha sempre com a lista do mês em curso
  function comDesfazerDespensa(texto: string, alteracao: () => void) {
    setDesfazer({ texto, chave: mesAtual, mes: mesDe(lista, mesAtual), despensa: lista.despensa })
    setAviso('')
    alteracao()
  }

  // Para o que mexe em várias partes: Anular repõe tudo como estava
  function comAnularTudo(texto: string, alteracao: () => void) {
    setDesfazer({ texto, chave: mesAtual, mes: mesDe(lista, mesAtual), lista, lidos: lidosAtuais.current })
    setAviso('')
    alteracao()
  }

  async function carregarFolha(ficheiro: File) {
    setDesfazer(null)
    setAviso('A ler o ficheiro…')
    try {
      const folha = await lerProdutosDeFicheiro(ficheiro)
      if (!folha.produtos.length) {
        setAviso('Não encontrei produtos neste ficheiro.')
        return
      }
      const atual = store.obter()
      const r = importarProdutos(atual, folha.produtos, mesAtual, novo)
      const partes = [
        `${r.novos} ${r.novos === 1 ? 'produto novo' : 'produtos novos'}`,
        `${r.atualizados} ${r.atualizados === 1 ? 'atualizado' : 'atualizados'}`,
        ...(r.paraLista ? [`${r.paraLista} ${r.paraLista === 1 ? 'foi' : 'foram'} para a lista de compras`] : []),
        ...(folha.ignoradas ? [`${folha.ignoradas} ${folha.ignoradas === 1 ? 'linha ignorada' : 'linhas ignoradas'}`] : []),
        ...(folha.linksRecusados ? [`${folha.linksRecusados} ${folha.linksRecusados === 1 ? 'link recusado' : 'links recusados'}`] : []),
      ]
      setDesfazer({ texto: partes.join(', '), chave: mesAtual, mes: mesDe(atual, mesAtual), lista: atual, lidos: lidosAtuais.current })
      setAviso('')
      store.alterar(() => r.lista)
      for (const p of folha.produtos) {
        if (p.preco !== null && lidosAtuais.current[normalizar(p.nome)]?.centimos !== p.preco) gravarLido(p.nome, { centimos: p.preco, origem: 'manual', loja: '', data: hoje, mes: mesAtual })
      }
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'Não consegui ler este ficheiro.')
    }
  }

  function descarregarFolha() {
    setDesfazer(null)
    setAviso('')
    guardarFicheiro('produtos-da-despensa.csv', folhaDeProdutos(lista, (n) => lidoDe(n)?.centimos), 'text/csv;charset=utf-8')
  }

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) {
      campoNome.current?.focus()
      return
    }
    const r = adicionarItem(lista, chave, nome, qty, cat, novo(), loja)
    store.alterar(() => r.lista)
    setAviso(r.repetido ? `«${r.repetido}» já está na lista.` : '')
    setDesfazer(null)
    setNome('')
    setQty('')
    setCat('auto')
    setLoja('')
    campoNome.current?.focus()
  }

  function exportarLista() {
    setDesfazer(null)
    const texto = textoDaLista(mes, titulo)
    if (!texto) {
      setAviso('Não há nada por comprar para exportar.')
      return
    }
    guardarFicheiro(`lista-de-compras-${chave}.txt`, texto, 'text/plain;charset=utf-8')
    setAviso('Lista exportada.')
  }

  function importarTexto(e: FormEvent) {
    e.preventDefault()
    const linhas = lerTextoLista(textoImportar)
    if (!linhas.length) {
      setDesfazer(null)
      setAviso('Não encontrei produtos nesse texto.')
      return
    }
    const r = importarLinhas(lista, chave, linhas, novo)
    const resumo = `${r.adicionados} ${r.adicionados === 1 ? 'produto adicionado' : 'produtos adicionados'}${r.repetidos ? `, ${r.repetidos} já na lista` : ''}`
    comDesfazer(resumo, () => store.alterar(() => r.lista))
    setTextoImportar('')
    setAImportar(false)
  }

  async function lerFicheiro(ficheiro: File | undefined) {
    if (!ficheiro) return
    setTextoImportar(await ficheiro.text())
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

  if (aComprar) {
    return (
      <div className="pagina">
        <IrAsCompras
          itens={mes.items}
          lojas={lojasAtivas(lista)}
          textoPreco={textoPreco}
          precoDe={precoDe}
          onMarcar={(id) => store.alterar((l) => alternarItem(l, chave, id, Date.now()))}
          onConcluir={(amount, lojaId) => {
            comDesfazer(`Compra registada: ${formatarEuros(amount)}`, () => store.alterar((l) => registarCompra(l, chave, { date: hoje.startsWith(chave) ? hoje : `${chave}-01`, amount, store: lojaId, note: '', removerComprados: true }, novo())))
            setAComprar(false)
          }}
          onSair={() => setAComprar(false)}
        />
      </div>
    )
  }

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Casa</h2>
        {painel === 'lista' ? <div className="dia-nav">
          <button type="button" className="secundario" aria-label="Mês anterior" onClick={() => mudarMes(-1)}>‹</button>
          <strong className="relatorio-mes">{titulo}</strong>
          <button type="button" className="secundario" aria-label="Mês seguinte" onClick={() => mudarMes(1)}>›</button>
        </div> : null}
        <span role="status" className="estado">{store.estado() === 'porEnviar' ? '📴 Guardada neste computador. Envio quando houver ligação' : store.estado() === 'aGuardar' ? '⟳ A guardar…' : '☁ Guardada na conta'}</span>
      </div>

      <div className="registar" role="group" aria-label="Partes de Casa">
        {partesCasa({ receitas: Boolean(receitas), partilha: Boolean(partilha), apagao, prendas }).map((p) => (
          <button type="button" key={p.id} className="separador" aria-pressed={painel === p.id} onClick={() => setPainel(p.id)}>{p.nome}</button>
        ))}
      </div>

      <div aria-live="polite" className="refeicoes-aviso">
        {desfazer ? (
          <>
            <span>{desfazer.texto}</span>
            <button
              type="button"
              className="secundario"
              onClick={() => {
                if (desfazer.lidos) {
                  lidosAtuais.current = desfazer.lidos
                  guardarLidos(armazem, uid, desfazer.lidos)
                  setLidos(desfazer.lidos)
                }
                store.alterar((l) => {
                  if (desfazer.lista) return desfazer.lista
                  const reposta = repor(l, desfazer.chave, desfazer.mes)
                  return l.despensa ? { ...reposta, despensa: desfazer.despensa ?? [] } : reposta
                })
                setDesfazer(null)
              }}
            >Anular</button>
          </>
        ) : aviso ? <span>{aviso}</span> : null}
      </div>

      {painel === 'despensa' ? <DespensaPainel store={store} lista={lista} chave={mesAtual} onAviso={(t) => { setDesfazer(null); setAviso(t) }} comDesfazer={comDesfazerDespensa} textoPreco={textoPreco} formPreco={formPreco} aEditarPreco={aEditarPreco} onEditarPreco={setAEditarPreco} lojas={lojas} onCarregarFolha={(f) => void carregarFolha(f)} onDescarregarFolha={descarregarFolha} /> : null}

      {painel === 'ementa' ? <EmentaPainel listarReceitas={listarReceitas} calcularKcal={calcularKcal} store={store} lista={lista} hoje={hoje} chave={mesAtual} novo={novo} comDesfazer={comAnularTudo} /> : null}
      {painel === 'receitas' ? (typeof receitas === 'function' ? receitas(nomesEvitar(lista)) : receitas) : null}
      {painel === 'evitar' ? <EvitarPainel store={store} lista={lista} comDesfazer={comAnularTudo} /> : null}
      {painel === 'apagao' && apagao ? <ApagaoPainel store={store} lista={lista} hoje={hoje} comDesfazer={comAnularTudo} /> : null}
      {painel === 'prendas' && prendas ? <PrendasPainel store={store} lista={lista} hoje={hoje} comDesfazer={comAnularTudo} /> : null}
      {painel === 'partilha' && partilha ? <PartilhaPainel store={store} api={partilha} copiar={copiar} /> : null}

      {painel === 'lojas' ? <LojasPainel store={store} lista={lista} onAviso={(t) => { setDesfazer(null); setAviso(t) }} comAnular={comAnularTudo} /> : null}

      <div className="dia-colunas" hidden={painel !== 'lista'}>
        <main className="dia-principal">
        <section className="cartao">
          <div className="momento-topo">
            <h3>Por comprar ({pendentes.length})</h3>
            {estimativa > 0 ? <small title="Soma os preços lidos, os escritos por ti e as estimativas do modelo local">Total aproximado {formatarEuros(estimativa)}</small> : null}
          </div>
          {claude ? (
            <ProcurarClaude
              produtos={pendentes.length}
              jaHoje={jaProcurouHoje(armazem, uid, hoje)}
              onProcurar={async () => {
                const semLink = new Set(conhecidos.filter((p) => !p.link).map((p) => normalizar(p.name)))
                const r = await procurarPrecos(pendentes.map((x) => x.name), claude, lerPagina, pedirLocal, mesAtual, hoje, (nomeProduto, preco, link) => {
                  gravarLido(nomeProduto, preco)
                  // o mais barato chega por último: fica como link do produto, para a leitura mensal
                  if (semLink.has(normalizar(nomeProduto))) store.alterar((l) => definirLink(l, nomeProduto, link))
                })
                marcarProcura(armazem, uid, hoje)
                return r
              }}
            />
          ) : null}
          <form className="form-lista" onSubmit={adicionar}>
            <input ref={campoNome} name="item" autoComplete="off" list="produtos-conhecidos" aria-label="Item" placeholder="O que falta comprar…" value={nome} onChange={(e) => setNome(e.target.value)} />
            <datalist id="produtos-conhecidos">{conhecidos.map((p) => <option key={p.name} value={p.name} />)}</datalist>
            <input name="quantidade" autoComplete="off" aria-label="Quantidade" placeholder="Qtd." value={qty} onChange={(e) => setQty(e.target.value)} />
            <select name="categoria" aria-label="Categoria" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="auto">Automático</option>
              {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <input name="loja-item" autoComplete="off" list="lojas-conhecidas" aria-label="Loja do produto" placeholder="Loja" value={loja} onChange={(e) => setLoja(e.target.value)} />
            <datalist id="lojas-conhecidas">{lojas.map((l) => <option key={l} value={l} />)}</datalist>
            <button type="submit" className="secundario">Adicionar</button>
          </form>

          {habituais.length ? (
            <div className="sugestoes" role="group" aria-label="Produtos habituais">
              {habituais.map((p) => (
                <button
                  type="button"
                  className="sugestao"
                  key={p.name}
                  aria-label={`Adicionar ${p.name}`}
                  onClick={() => {
                    const r = adicionarItem(lista, chave, p.name, '', 'auto', novo())
                    store.alterar(() => r.lista)
                    setDesfazer(null)
                    setAviso('')
                  }}
                >+ {p.name}</button>
              ))}
            </div>
          ) : null}

          {pendentes.length ? <FiltroProdutos filtro={filtro} onMudar={setFiltro} lojas={lojas} onde="lista de compras" /> : null}
          {pendentes.length === 0 ? <p className="vazio lista-vazia">Nada por comprar neste mês.</p> : pendentesVistos.length === 0 ? <p className="vazio lista-vazia">Nada encontrado com este filtro ({pendentes.length} por comprar).</p> : CATEGORIAS.map((c) => {
            const itens = pendentesVistos.filter((x) => x.cat === c.id)
            return itens.length ? (
              <div key={c.id} className="grupo-lista">
                <h4>{c.nome}</h4>
                <ul className="itens">
                  {itens.map((x) => (
                    <li key={x.id}>
                      <label className="opcao item-nome">
                        <input type="checkbox" checked={false} onChange={() => store.alterar((l) => alternarItem(l, chave, x.id, Date.now()))} />
                        <Quantidade qty={x.qty} />{x.name}
                      </label>
                      <small>{[x.store, textoPreco(x.name)].filter(Boolean).join(' · ')}</small>
                      {naDespensa.has(normalizar(x.name)) ? null : <button type="button" className="sugestao" aria-expanded={aEditarPreco === x.name} aria-label={`Definir preço de ${x.name}`} onClick={() => setAEditarPreco(aEditarPreco === x.name ? null : x.name)}>€</button>}
                      <button type="button" className="remover" aria-label={`Remover ${x.name}`} onClick={() => comDesfazer(`Removido: ${x.name}`, () => store.alterar((l) => removerItem(l, chave, x.id)))}>×</button>
                      {aEditarPreco === x.name && !naDespensa.has(normalizar(x.name)) ? formPreco(x.name) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null
          })}

          <div className="sugestoes acoes-lista">
            {pendentes.length || comprados.length ? <button type="button" className="secundario" onClick={() => setAComprar(true)}>Ir às compras</button> : null}
            <button type="button" className="sugestao" onClick={trazer}>↺ Trazer do mês anterior</button>
            <button type="button" className="sugestao" onClick={() => void copiarLista()}>Copiar lista</button>
            <button type="button" className="sugestao" onClick={exportarLista}>Exportar lista</button>
            <button type="button" className="sugestao" aria-expanded={aImportar} onClick={() => setAImportar(!aImportar)}>Adicionar uma lista</button>
          </div>

          {aImportar ? (
            <form className="form-importar" onSubmit={importarTexto}>
              <label>
                Cola a lista, um produto por linha ou separados por vírgulas
                <textarea name="lista" rows={5} autoComplete="off" placeholder={'Leite (2) · Continente\nOvos\nArroz, massa, atum'} value={textoImportar} onChange={(e) => setTextoImportar(e.target.value)} />
              </label>
              <div className="acoes">
                <button type="submit" className="secundario">Adicionar à lista</button>
                <label className="botao-secundario">
                  Abrir ficheiro .txt
                  <input type="file" accept=".txt,text/plain" className="so-leitor" onChange={(e) => { void lerFicheiro(e.target.files?.[0]); e.target.value = '' }} />
                </label>
              </div>
            </form>
          ) : null}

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
                      <Quantidade qty={x.qty} />{x.name}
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
            lojas={lojasAtivas(lista)}
            onRegistar={(d) => comDesfazer(`Compra registada: ${formatarEuros(d.amount)}`, () => store.alterar((l) => registarCompra(l, chave, d, novo())))}
          />
          {mes.buys.length ? (
            <ul className="itens lista-compras">
              {[...mes.buys].sort((a, b) => b.date.localeCompare(a.date)).map((b) => (
                <li key={b.id}>
                  <span className="item-nome">{formatarData(b.date)} · {nomeDaLoja(lista, b.store)}{b.note ? ` · ${b.note}` : ''}</span>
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
