import { useEffect, useState, type FormEvent } from 'react'
import { formatarData } from '../dados/resumoDia'
import { gerarIcs, novoEventoPessoal, recolherEventos, urlGoogle, type EventoPessoal, type Preferencias } from './calendario'

export type ConfigCalendario = { plano: string | null; preferencias: Preferencias; pessoais?: EventoPessoal[] }

type Props = {
  hoje: string
  carregar: () => Promise<ConfigCalendario>
  abrirExterno: (url: string) => Promise<void>
  guardarFicheiro: (nome: string, conteudo: string) => void
  guardarPessoais: (eventos: EventoPessoal[]) => Promise<void>
}

function FormEvento({ hoje, onCriar }: { hoje: string; onCriar: (e: EventoPessoal) => Promise<boolean> }) {
  const [titulo, setTitulo] = useState('')
  const [data, setData] = useState(hoje)
  const [inicio, setInicio] = useState('09:00')
  const [minutos, setMinutos] = useState('60')
  const [notas, setNotas] = useState('')
  const [erro, setErro] = useState('')

  async function submeter(e: FormEvent) {
    e.preventDefault()
    const r = novoEventoPessoal({ titulo, data, inicio, minutos, notas }, hoje, crypto.randomUUID())
    if ('erro' in r) {
      setErro(r.erro)
      return
    }
    setErro('')
    if (await onCriar(r.evento)) {
      setTitulo('')
      setNotas('')
    }
  }

  return (
    <form className="form-campos" onSubmit={(e) => void submeter(e)}>
      <label className="campo-inteiro">Título<input name="titulo" autoComplete="off" maxLength={80} placeholder="Por exemplo, consulta…" value={titulo} onChange={(e) => setTitulo(e.target.value)} /></label>
      <label>Data<input name="data" type="date" min={hoje} autoComplete="off" value={data} onChange={(e) => setData(e.target.value)} /></label>
      <label>Hora<input name="hora" type="time" autoComplete="off" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
      <label>Duração (min)<input name="duracao" type="number" min="5" max="1440" autoComplete="off" value={minutos} onChange={(e) => setMinutos(e.target.value)} /></label>
      <label>Notas<input name="notas" autoComplete="off" maxLength={200} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>
      {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
      <button type="submit" className="campo-inteiro">Criar evento</button>
    </form>
  )
}

export function CalendarioPage({ hoje, carregar, abrirExterno, guardarFicheiro, guardarPessoais }: Props) {
  const [config, setConfig] = useState<ConfigCalendario | null>(null)
  const [erro, setErro] = useState('')
  const [erroGuardar, setErroGuardar] = useState('')

  useEffect(() => {
    let ativo = true
    carregar().then((c) => {
      if (ativo) setConfig(c)
    }).catch(() => {
      if (ativo) setErro('Não foi possível carregar o calendário. Verifica a internet e volta a abrir esta secção.')
    })
    return () => {
      ativo = false
    }
  }, [carregar])

  const pessoais = config?.pessoais ?? []
  const eventos = config ? recolherEventos(config.plano, config.preferencias, hoje, pessoais) : []

  async function mudarPessoais(novos: EventoPessoal[]): Promise<boolean> {
    setErroGuardar('')
    try {
      await guardarPessoais(novos)
      setConfig((c) => (c ? { ...c, pessoais: novos } : c))
      return true
    } catch {
      setErroGuardar('Não foi possível guardar. Verifica a internet e tenta de novo.')
      return false
    }
  }

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Calendário</h2>
        {eventos.length ? (
          <button type="button" className="secundario" onClick={() => guardarFicheiro('diario-de-vida.ics', gerarIcs(eventos, new Date()))}>Descarregar calendário (.ics)</button>
        ) : null}
      </div>
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      {erroGuardar ? <p role="alert" className="erro">{erroGuardar}</p> : null}
      <div className="dia-colunas">
        <main className="dia-principal">
          <section className="cartao">
            <h3>Próximos eventos</h3>
            {!erro && !config ? <p role="status" className="vazio">A carregar…</p> : null}
            {config && !eventos.length ? <p className="vazio">Ainda não há eventos. Cria o primeiro aqui ao lado.</p> : null}
            {eventos.length ? (
              <ul>
                {eventos.map((e) => (
                  <li className="sessao" key={`${e.tipo}-${e.id ?? e.data}`}>
                    <div className="item-nome">
                      <span>{e.titulo}</span>
                      <small>{formatarData(e.data)} · {e.inicio} às {e.fim}{e.detalhes ? ` · ${e.detalhes}` : ''}</small>
                    </div>
                    <button type="button" className="secundario" aria-label={`Adicionar ${e.titulo} de ${formatarData(e.data)} ao Google Calendar`} onClick={() => void abrirExterno(urlGoogle(e))}>Google Calendar</button>
                    {e.tipo === 'pessoal' ? (
                      <button type="button" className="remover" aria-label={`Apagar ${e.titulo}`} onClick={() => void mudarPessoais(pessoais.filter((p) => p.id !== e.id))}>×</button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </main>
        <aside className="dia-lateral coluna-larga" aria-label="Novo evento">
          <section className="cartao">
            <h3>Novo evento</h3>
            {config ? <FormEvento hoje={hoje} onCriar={(e) => mudarPessoais([...pessoais, e])} /> : null}
          </section>
        </aside>
      </div>
    </div>
  )
}
