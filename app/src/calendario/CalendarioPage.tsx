import { useEffect, useState } from 'react'
import { formatarData } from '../dados/resumoDia'
import { gerarIcs, recolherEventos, urlGoogle, type Preferencias } from './calendario'

export type ConfigCalendario = { plano: string | null; preferencias: Preferencias }

type Props = {
  hoje: string
  carregar: () => Promise<ConfigCalendario>
  abrirExterno: (url: string) => Promise<void>
  guardarFicheiro: (nome: string, conteudo: string) => void
}

export function CalendarioPage({ hoje, carregar, abrirExterno, guardarFicheiro }: Props) {
  const [config, setConfig] = useState<ConfigCalendario | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let ativo = true
    carregar().then((c) => {
      if (ativo) setConfig(c)
    }).catch(() => {
      if (ativo) setErro('Não foi possível carregar o plano. Verifica a internet e volta a abrir esta secção.')
    })
    return () => {
      ativo = false
    }
  }, [carregar])

  const eventos = config ? recolherEventos(config.plano, config.preferencias, hoje) : []

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Calendário</h2>
        {eventos.length ? (
          <button type="button" className="secundario" onClick={() => guardarFicheiro('diario-de-vida.ics', gerarIcs(eventos, new Date()))}>Descarregar calendário (.ics)</button>
        ) : null}
      </div>
      <section className="cartao">
        <h3>Próximos eventos</h3>
        {erro ? <p role="alert" className="erro">{erro}</p> : null}
        {!erro && !config ? <p role="status" className="vazio">A carregar…</p> : null}
        {config && !eventos.length ? <p className="vazio">Ainda não há eventos. Os treinos vêm do plano e as pesagens dos lembretes, criados na app antiga.</p> : null}
        {eventos.length ? (
          <ul>
            {eventos.map((e) => (
              <li className="sessao" key={`${e.tipo}-${e.data}`}>
                <div className="item-nome">
                  <span>{e.titulo}</span>
                  <small>{formatarData(e.data)} · {e.inicio} às {e.fim} · {e.detalhes}</small>
                </div>
                <button type="button" className="secundario" aria-label={`Adicionar ${e.titulo} de ${formatarData(e.data)} ao Google Calendar`} onClick={() => void abrirExterno(urlGoogle(e))}>Google Calendar</button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  )
}
