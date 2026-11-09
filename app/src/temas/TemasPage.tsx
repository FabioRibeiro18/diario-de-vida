import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  FREQUENCIAS, dataCurta, formatarData, nomeFrequencia, notasDe, ordenarTemas, prazoDe, proximaDepoisDe, textoPrazo,
  type EstadoTema, type NotaTema, type NovoTema, type Tema, type TemasApi,
} from './temas'

type Vista = 'abertos' | 'resolvidos'

function FormTema({ hoje, inicial, onGuardar, onCancelar }: {
  hoje: string
  inicial?: Tema
  onGuardar: (t: NovoTema) => Promise<void>
  onCancelar: () => void
}) {
  const [t, setT] = useState<NovoTema>(() => inicial
    ? { titulo: inicial.titulo, descricao: inicial.descricao, contacto: inicial.contacto, frequencia_dias: inicial.frequencia_dias, proxima_verificacao: inicial.proxima_verificacao, partilhado: inicial.partilhado, aviso_email: inicial.aviso_email }
    : { titulo: '', descricao: '', contacto: '', frequencia_dias: 30, proxima_verificacao: hoje, partilhado: true, aviso_email: false })
  const [erro, setErro] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    if (!t.titulo.trim()) {
      setErro('Dá um nome ao tema.')
      return
    }
    setAGuardar(true)
    setErro('')
    try {
      await onGuardar({ ...t, titulo: t.titulo.trim(), descricao: t.descricao.trim(), contacto: t.contacto.trim() })
    } catch {
      setErro('Não foi possível guardar. Verifica a internet e tenta de novo.')
      setAGuardar(false)
    }
  }

  return (
    <section className="cartao">
      <h3>{inicial ? 'Editar tema' : 'Novo tema'}</h3>
      <form className="form-campos" onSubmit={(e) => void submeter(e)}>
        <label className="campo-inteiro">Tema<input name="titulo" autoComplete="off" maxLength={200} placeholder="Ex.: Consulta de fertilidade no hospital" value={t.titulo} onChange={(e) => setT({ ...t, titulo: e.target.value })} /></label>
        <label className="campo-inteiro">O que acompanhar<textarea name="descricao" rows={3} maxLength={4000} placeholder="Ex.: Fomos encaminhados em outubro. Saber em que ponto está a fila." value={t.descricao} onChange={(e) => setT({ ...t, descricao: e.target.value })} /></label>
        <label className="campo-inteiro">Contacto<input name="contacto" autoComplete="off" maxLength={1000} placeholder="Ex.: Serviço de Ginecologia, telefone ou email" value={t.contacto} onChange={(e) => setT({ ...t, contacto: e.target.value })} /></label>
        <label>
          Verificar
          <select name="frequencia" value={t.frequencia_dias} onChange={(e) => setT({ ...t, frequencia_dias: Number(e.target.value) })}>
            {FREQUENCIAS.some((f) => f.dias === t.frequencia_dias) ? null : <option value={t.frequencia_dias}>{nomeFrequencia(t.frequencia_dias)}</option>}
            {FREQUENCIAS.map((f) => <option key={f.dias} value={f.dias}>{f.nome}</option>)}
          </select>
        </label>
        <label>Próxima verificação<input name="proxima" type="date" value={t.proxima_verificacao ?? ''} onChange={(e) => setT({ ...t, proxima_verificacao: e.target.value || null })} /></label>
        {inicial ? null : <label className="campo-inteiro opcao"><input name="partilhado" type="checkbox" checked={t.partilhado} onChange={(e) => setT({ ...t, partilhado: e.target.checked })} />Partilhar com a casa</label>}
        <label className="campo-inteiro opcao"><input name="aviso-email" type="checkbox" checked={t.aviso_email} onChange={(e) => setT({ ...t, aviso_email: e.target.checked })} />Avisar por email quando chegar a data (quando o Hermes estiver ligado)</label>
        {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
        <div className="acoes-linha campo-inteiro">
          <button type="submit" disabled={aGuardar}>{aGuardar ? 'A guardar…' : 'Guardar'}</button>
          <button type="button" className="botao-secundario" onClick={onCancelar}>Cancelar</button>
        </div>
      </form>
    </section>
  )
}

function CartaoTema({ tema, notas, hoje, eu, api, onMudou, onEditar }: {
  tema: Tema
  notas: NotaTema[]
  hoje: string
  eu: string
  api: TemasApi
  onMudou: (t: Tema | null, nota?: NotaTema) => void
  onEditar: () => void
}) {
  const [texto, setTexto] = useState('')
  const [data, setData] = useState(hoje)
  const [aRegistar, setARegistar] = useState(false)
  const [verTudo, setVerTudo] = useState(false)
  const [erro, setErro] = useState('')
  const prazo = prazoDe(tema, hoje)
  const ultima = notas[0]

  const tentar = async (f: () => Promise<void>) => {
    setErro('')
    try {
      await f()
    } catch {
      setErro('Não foi possível guardar. Verifica a internet e tenta de novo.')
    }
  }

  const registar = (e: FormEvent) => {
    e.preventDefault()
    if (!texto.trim()) return
    void tentar(async () => {
      const nota = await api.registarNota(tema.id, data, texto.trim())
      const proxima = proximaDepoisDe(data, tema.frequencia_dias)
      const atualizado = tema.estado === 'ativo' && (!tema.proxima_verificacao || tema.proxima_verificacao < proxima)
        ? await api.alterar(tema.id, { proxima_verificacao: proxima })
        : tema
      setTexto('')
      setARegistar(false)
      onMudou(atualizado, nota)
    })
  }

  const mudarEstado = (estado: EstadoTema) => void tentar(async () => {
    const patch: Partial<NovoTema & { estado: EstadoTema }> = { estado }
    if (estado === 'ativo' && (!tema.proxima_verificacao || tema.proxima_verificacao < hoje)) patch.proxima_verificacao = hoje
    onMudou(await api.alterar(tema.id, patch))
  })

  const apagar = () => {
    if (!window.confirm(`Apagar "${tema.titulo}" e todo o histórico? Não dá para desfazer.`)) return
    void tentar(async () => {
      await api.apagar(tema.id)
      onMudou(null)
    })
  }

  const visiveis = verTudo ? notas : notas.slice(0, 3)

  return (
    <section className={`cartao${prazo ? ` prazo-${prazo.tipo}` : ''}`} aria-label={tema.titulo}>
      <div className="tema-topo">
        <h3>{tema.titulo}</h3>
        {prazo ? <span className="etiqueta-prazo">{textoPrazo(prazo)}</span> : <span className="etiqueta-prazo">{tema.estado === 'pausado' ? 'Em pausa' : tema.estado === 'resolvido' ? 'Resolvido' : 'Sem data'}</span>}
      </div>
      {tema.descricao ? <p className="detalhe">{tema.descricao}</p> : null}
      <p className="detalhe">
        {nomeFrequencia(tema.frequencia_dias)}
        {tema.proxima_verificacao && tema.estado === 'ativo' ? ` · próxima a ${formatarData(tema.proxima_verificacao)}` : ''}
        {tema.partilhado ? ' · partilhado' : ' · só teu'}
        {tema.aviso_email ? ' · aviso por email' : ''}
      </p>
      {tema.contacto ? <p className="detalhe">Contacto: {tema.contacto}</p> : null}

      <h4>Ponto de situação</h4>
      {ultima ? (
        <ul className="linha-tempo">
          {visiveis.map((n) => (
            <li key={n.id}>
              <time dateTime={n.data} title={formatarData(n.data)}>{dataCurta(n.data)}</time>
              <div>
                <span>{n.texto}</span>
                {n.origem === 'hermes' || n.user_id !== eu ? <small>{n.origem === 'hermes' ? 'Registado pelo Hermes' : 'Registado pela casa'}</small> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="vazio">Ainda não há registos.</p>}
      {notas.length > 3 ? <button type="button" className="botao-secundario" onClick={() => setVerTudo(!verTudo)}>{verTudo ? 'Mostrar menos' : `Ver todo o histórico (${notas.length})`}</button> : null}

      {aRegistar ? (
        <form className="form-campos" onSubmit={registar}>
          <label className="campo-inteiro">O que soubeste<textarea name="nota" rows={3} maxLength={4000} autoFocus placeholder="Ex.: Liguei ao hospital: ainda estamos em lista de espera, previsão de 4 meses." value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
          <label>Data<input name="data-nota" type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value || hoje)} /></label>
          <div className="acoes-linha campo-inteiro">
            <button type="submit" disabled={!texto.trim()}>Guardar registo</button>
            <button type="button" className="botao-secundario" onClick={() => setARegistar(false)}>Cancelar</button>
          </div>
        </form>
      ) : null}

      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      <div className="acoes-linha">
        {!aRegistar && tema.estado !== 'resolvido' ? <button type="button" onClick={() => { setData(hoje); setARegistar(true) }}>Registar ponto de situação</button> : null}
        <button type="button" className="botao-secundario" onClick={onEditar}>Editar</button>
        {tema.estado === 'ativo' ? <button type="button" className="botao-secundario" onClick={() => mudarEstado('pausado')}>Pausar</button> : null}
        {tema.estado !== 'ativo' ? <button type="button" className="botao-secundario" onClick={() => mudarEstado('ativo')}>Reabrir</button> : null}
        {tema.estado !== 'resolvido' ? <button type="button" className="botao-secundario" onClick={() => mudarEstado('resolvido')}>Marcar como resolvido</button> : null}
        {tema.user_id === eu ? <button type="button" className="botao-secundario" onClick={apagar}>Apagar</button> : null}
      </div>
    </section>
  )
}

export function TemasPage({ api, hoje, uid }: { api: TemasApi; hoje: string; uid: string }) {
  const [temas, setTemas] = useState<Tema[] | null>(null)
  const [notas, setNotas] = useState<NotaTema[]>([])
  const [erro, setErro] = useState(false)
  const [vista, setVista] = useState<Vista>('abertos')
  const [editar, setEditar] = useState<Tema | 'novo' | null>(null)

  const carregar = useCallback(() => {
    api.listar().then((r) => {
      setTemas(r.temas)
      setNotas(r.notas)
      setErro(false)
    }).catch(() => setErro(true))
  }, [api])

  useEffect(carregar, [carregar])

  const mudou = (id: string) => (t: Tema | null, nota?: NotaTema) => {
    setTemas((ts) => (ts ?? []).flatMap((x) => (x.id !== id ? [x] : t ? [t] : [])))
    if (!t) setNotas((ns) => ns.filter((n) => n.tema_id !== id))
    else if (nota) setNotas((ns) => [nota, ...ns])
  }

  const guardar = async (novo: NovoTema) => {
    if (editar === 'novo') {
      const t = await api.criar(novo)
      setTemas((ts) => [...(ts ?? []), t])
    } else if (editar) {
      const { partilhado: _p, ...resto } = novo
      const t = await api.alterar(editar.id, resto)
      setTemas((ts) => (ts ?? []).map((x) => (x.id === t.id ? t : x)))
    }
    setEditar(null)
  }

  const lista = ordenarTemas(temas ?? []).filter((t) => (vista === 'resolvidos') === (t.estado === 'resolvido'))

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Temas a acompanhar</h2>
        <div className="dia-nav" role="group" aria-label="Vista">
          <button type="button" className="separador" aria-pressed={vista === 'abertos'} onClick={() => setVista('abertos')}>Em curso</button>
          <button type="button" className="separador" aria-pressed={vista === 'resolvidos'} onClick={() => setVista('resolvidos')}>Resolvidos</button>
          {editar ? null : <button type="button" onClick={() => setEditar('novo')}>Novo tema</button>}
        </div>
      </div>
      {editar ? <FormTema key={editar === 'novo' ? 'novo' : editar.id} hoje={hoje} inicial={editar === 'novo' ? undefined : editar} onGuardar={guardar} onCancelar={() => setEditar(null)} /> : null}
      {erro ? <p role="alert" className="erro">Não foi possível carregar os temas. Verifica a internet e <button type="button" className="botao-secundario" onClick={carregar}>tenta de novo</button>.</p> : null}
      {!erro && temas === null ? <p role="status" className="vazio">A carregar…</p> : null}
      {temas !== null && lista.length === 0 && !editar ? (
        <p className="vazio">{vista === 'abertos' ? 'Ainda não há temas. Cria um para acompanhar, por exemplo, a fila de uma consulta.' : 'Ainda não há temas resolvidos.'}</p>
      ) : null}
      <div className="cartoes">
        {lista.map((t) => (
          <CartaoTema key={t.id} tema={t} notas={notasDe(notas, t.id)} hoje={hoje} eu={uid} api={api} onMudou={mudou(t.id)} onEditar={() => setEditar(t)} />
        ))}
      </div>
    </div>
  )
}
