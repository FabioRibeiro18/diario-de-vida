import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { evitadosEm } from '../compras/ementa'
import {
  etiqueta, filtrar, formatarData, formatarMedia, linhasIngredientes, media, notasDe, ordenar, paraColunas,
  type Nota, type Ordem, type Receita, type ReceitasApi,
} from './receitas'

const NOTAS: Nota[] = [1, 2, 3, 4, 5]
const ROTULO_MINHA = 'A tua nota'
const ROTULO_PAR = 'Nota do teu par'

const nomeEstrelas = (n: number) => (n === 1 ? '1 estrela' : `${n} estrelas`)

type Rascunho = { nome: string; ingredientes: string; notas: string; minha: Nota | null; par: Nota | null }
const VAZIO: Rascunho = { nome: '', ingredientes: '', notas: '', minha: null, par: null }

/** Escolha de 1 a 5 estrelas com rádios nativos: setas mudam a nota, cada estrela tem nome para leitores de ecrã. */
function EscolhaEstrelas({ legenda, valor, onMudar }: { legenda: string; valor: Nota | null; onMudar: (n: Nota | null) => void }) {
  const nome = useId()
  return (
    <fieldset className="estrelas-escolha">
      <legend>{legenda}</legend>
      <div className="estrelas-linha">
        {NOTAS.map((n) => (
          <label key={n} className={valor !== null && n <= valor ? 'estrela cheia' : 'estrela'}>
            <input type="radio" name={nome} value={n} checked={valor === n} onChange={() => onMudar(n)} aria-label={nomeEstrelas(n)} />
            <span aria-hidden="true">★</span>
          </label>
        ))}
        <button type="button" className="secundario" disabled={valor === null} onClick={() => onMudar(null)} aria-label={`Limpar ${legenda.toLowerCase()}`}>Limpar</button>
      </div>
    </fieldset>
  )
}

function Estrelas({ rotulo, valor }: { rotulo: string; valor: Nota | null }) {
  return (
    <div className="estrelas-ver">
      <span>{rotulo}</span>
      {valor === null
        ? <span className="suave">Sem nota</span>
        : <span role="img" aria-label={`${valor} de 5 estrelas`} className="estrelas-icones">{'★'.repeat(valor)}<span className="apagada">{'★'.repeat(5 - valor)}</span></span>}
    </div>
  )
}

function FormReceita({ eu, aEditar, onGuardado, onCancelar }: {
  eu: string
  aEditar: Receita | null
  onGuardado: (campos: Parameters<ReceitasApi['criar']>[0]) => Promise<void>
  onCancelar: () => void
}) {
  const [r, setR] = useState<Rascunho>(() => {
    if (!aEditar) return VAZIO
    const { minha, par } = notasDe(aEditar, eu)
    return { nome: aEditar.nome, ingredientes: aEditar.ingredientes, notas: aEditar.notas, minha, par }
  })
  const [erro, setErro] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    if (!r.nome.trim()) {
      setErro('Dá um nome ao prato.')
      return
    }
    setAGuardar(true)
    setErro('')
    try {
      await onGuardado({
        nome: r.nome.trim(),
        ingredientes: linhasIngredientes(r.ingredientes).join('\n'),
        notas: r.notas.trim(),
        ...paraColunas(aEditar?.user_id ?? eu, eu, r.minha, r.par),
      })
      if (!aEditar) setR(VAZIO)
    } catch {
      setErro('Não foi possível guardar. Verifica a internet e tenta de novo.')
    }
    setAGuardar(false)
  }

  const temConteudo = r.nome || r.ingredientes || r.notas || r.minha !== null || r.par !== null

  return (
    <section className="cartao" aria-label={aEditar ? 'Editar receita' : 'Nova receita'}>
      <h3>{aEditar ? `Editar "${aEditar.nome}"` : 'Nova receita'}</h3>
      <form className="form-campos" onSubmit={(e) => void submeter(e)}>
        <label className="campo-inteiro">Nome do prato<input name="nome" autoComplete="off" maxLength={200} placeholder="Ex.: Bacalhau à Brás" value={r.nome} onChange={(e) => setR({ ...r, nome: e.target.value })} /></label>
        <label className="campo-inteiro">Ingredientes (um por linha)<textarea name="ingredientes" rows={5} maxLength={4000} placeholder={'Ex.:\n400 g de bacalhau desfiado\n6 ovos\n1 cebola'} value={r.ingredientes} onChange={(e) => setR({ ...r, ingredientes: e.target.value })} /></label>
        <label className="campo-inteiro">Notas<textarea name="notas" rows={3} maxLength={4000} placeholder="Ex.: Da próxima vez, menos sal." value={r.notas} onChange={(e) => setR({ ...r, notas: e.target.value })} /></label>
        <EscolhaEstrelas legenda={ROTULO_MINHA} valor={r.minha} onMudar={(minha) => setR({ ...r, minha })} />
        <EscolhaEstrelas legenda={ROTULO_PAR} valor={r.par} onMudar={(par) => setR({ ...r, par })} />
        {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
        <div className="acoes-linha campo-inteiro">
          <button type="submit" disabled={aGuardar}>{aGuardar ? 'A guardar…' : aEditar ? 'Guardar alterações' : 'Guardar receita'}</button>
          {aEditar || temConteudo ? <button type="button" className="secundario" onClick={() => { setR(VAZIO); setErro(''); onCancelar() }}>Cancelar</button> : null}
        </div>
      </form>
    </section>
  )
}

function CartaoReceita({ receita, eu, evitar, onEditar, onApagar }: { receita: Receita; eu: string; evitar: string[]; onEditar: () => void; onApagar: () => Promise<void> }) {
  const [erro, setErro] = useState('')
  const { minha, par } = notasDe(receita, eu)
  const m = media(receita)
  const et = etiqueta(receita)
  const ingredientes = linhasIngredientes(receita.ingredientes)
  const naoGostamos = evitadosEm(ingredientes, evitar)

  const apagar = () => {
    if (!window.confirm(`Apagar a receita "${receita.nome}"? Não dá para desfazer.`)) return
    setErro('')
    onApagar().catch(() => setErro('Não foi possível apagar. Verifica a internet e tenta de novo.'))
  }

  return (
    <section className="cartao receita" aria-label={receita.nome}>
      <div className="tema-topo">
        <h3>{receita.nome}</h3>
        {naoGostamos.length ? <span className="etiqueta-prazo etiqueta-evitar" title="Está na lista Não gostamos">tem {naoGostamos.join(', ')}</span> : null}
        {et ? <span className={`etiqueta-prazo etiqueta-receita ${et.replace(/\s/g, '-').normalize('NFD').replace(/[̀-ͯ]/g, '')}`}>{et}</span> : null}
      </div>
      <p className="detalhe">
        <time dateTime={receita.criado_em}>{formatarData(receita.criado_em)}</time>
        {receita.user_id === eu ? '' : ' · registada pelo teu par'}
      </p>
      <div className="receita-notas">
        <Estrelas rotulo={ROTULO_MINHA} valor={minha} />
        <Estrelas rotulo={ROTULO_PAR} valor={par} />
        <div className="estrelas-ver"><span>Média</span><strong>{m === null ? '—' : formatarMedia(m)}</strong></div>
      </div>
      <h4>Ingredientes</h4>
      {ingredientes.length ? <ul className="ingredientes">{ingredientes.map((l, i) => <li key={i}>{l}</li>)}</ul> : <p className="vazio">Sem ingredientes registados.</p>}
      {receita.notas ? <><h4>Notas</h4><p className="receita-texto">{receita.notas}</p></> : null}
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      <div className="acoes-linha receita-acoes">
        <button type="button" className="secundario" onClick={onEditar} aria-label={`Editar ${receita.nome}`}>Editar</button>
        <button type="button" className="secundario" onClick={apagar} aria-label={`Apagar ${receita.nome}`}>Apagar</button>
      </div>
    </section>
  )
}

/** Com titulo=false, a página vive dentro de outra (parte Receitas da Casa) e não repete o título. */
export function ReceitasPage({ api, uid, titulo = true, evitar = [] }: { api: ReceitasApi; uid: string; titulo?: boolean; evitar?: string[] }) {
  const [receitas, setReceitas] = useState<Receita[] | null>(null)
  const [erro, setErro] = useState(false)
  const [aEditar, setAEditar] = useState<Receita | null>(null)
  const [termo, setTermo] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('recentes')

  const carregar = useCallback(() => {
    api.listar().then((r) => {
      setReceitas(r)
      setErro(false)
    }).catch(() => setErro(true))
  }, [api])

  useEffect(carregar, [carregar])

  const guardar = async (campos: Parameters<ReceitasApi['criar']>[0]) => {
    if (aEditar) {
      const r = await api.alterar(aEditar.id, campos)
      setReceitas((rs) => (rs ?? []).map((x) => (x.id === r.id ? r : x)))
      setAEditar(null)
    } else {
      const r = await api.criar(campos)
      setReceitas((rs) => [r, ...(rs ?? [])])
    }
  }

  const apagar = (id: string) => async () => {
    await api.apagar(id)
    setReceitas((rs) => (rs ?? []).filter((x) => x.id !== id))
    if (aEditar?.id === id) setAEditar(null)
  }

  const todas = receitas ?? []
  const lista = ordenar(filtrar(todas, termo), ordem)

  return (
    <div className="pagina">
      {titulo ? (
        <div className="dia-topo">
          <h2 className="titulo-pagina">Receitas</h2>
        </div>
      ) : null}
      <div className="receitas-grelha">
        <FormReceita key={aEditar?.id ?? 'nova'} eu={uid} aEditar={aEditar} onGuardado={guardar} onCancelar={() => setAEditar(null)} />
        <div className="receitas-lista">
          <div className="receitas-filtros" role="search">
            <label>Pesquisar<input type="search" name="pesquisa" autoComplete="off" placeholder="Prato ou ingrediente" value={termo} onChange={(e) => setTermo(e.target.value)} /></label>
            <label>Ordenar por
              <select name="ordem" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)}>
                <option value="recentes">Mais recentes</option>
                <option value="nota">Melhor nota</option>
                <option value="alfabetica">Ordem alfabética</option>
              </select>
            </label>
          </div>
          {erro ? <p role="alert" className="erro">Não foi possível carregar as receitas. Verifica a internet e <button type="button" className="secundario" onClick={carregar}>tenta de novo</button>.</p> : null}
          {!erro && receitas === null ? <p role="status" className="vazio">A carregar…</p> : null}
          {receitas !== null && todas.length === 0 ? <p className="vazio">Ainda não há receitas. Cozinhem qualquer coisa boa e registem-na aqui. 🍳</p> : null}
          {todas.length > 0 && lista.length === 0 ? <p className="vazio" role="status">Nenhuma receita com "{termo.trim()}". Experimenta outro prato ou ingrediente.</p> : null}
          <div className="cartoes receitas-cartoes">
            {lista.map((r) => <CartaoReceita key={r.id} receita={r} eu={uid} evitar={evitar} onEditar={() => { setAEditar(r); window.scrollTo?.({ top: 0, behavior: 'smooth' }) }} onApagar={apagar(r.id)} />)}
          </div>
        </div>
      </div>
    </div>
  )
}
