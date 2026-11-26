import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import type { DayStore } from '../dados/dayStore'
import { lerAusencia, type Ausencia } from '../dados/trabalho'
import { formatarData } from '../dados/resumoDia'
import { REPETICOES, fimDoEvento, gerarIcs, novoEventoPessoal, recolherEventos, urlGoogle, type Evento, type EventoPessoal, type Preferencias } from './calendario'

import { assinaturas, jaNoGoogle, juntarEventos, lerEventosGoogle, type ApiGoogle } from './googleCalendar'
import { LigarGoogle } from './LigarGoogle'
import { MesCalendario } from './MesCalendario'
import { OPCOES_AVISO, guardarMinutosAviso, lerMinutosAviso } from './avisosEventos'
import { somarDias } from '../dados/resumoDia'

export type ConfigCalendario = { plano: string | null; preferencias: Preferencias; pessoais?: EventoPessoal[] }

type Props = {
  hoje: string
  carregar: () => Promise<ConfigCalendario>
  abrirExterno: (url: string) => Promise<void>
  guardarFicheiro: (nome: string, conteudo: string) => void
  guardarPessoais: (eventos: EventoPessoal[]) => Promise<void>
  google?: ApiGoogle
  uid?: string
  armazem?: { getItem(k: string): string | null; setItem(k: string, v: string): void }
  pedirPermissao?: () => Promise<boolean>
  onMudou?: () => void
  // para mostrar na grelha as férias e folgas da página Trabalho
  dias?: Pick<DayStore, 'daysBetween' | 'refresh' | 'subscribe' | 'version'>
}

const SEM_DIAS = { subscribe: () => () => {}, version: () => 0 }

function FormEvento({ hoje, onCriar }: { hoje: string; onCriar: (e: EventoPessoal) => Promise<boolean> }) {
  const [titulo, setTitulo] = useState('')
  const [data, setData] = useState(hoje)
  const [inicio, setInicio] = useState('09:00')
  const [minutos, setMinutos] = useState('60')
  const [notas, setNotas] = useState('')
  const [repete, setRepete] = useState('')
  const [erro, setErro] = useState('')

  async function submeter(e: FormEvent) {
    e.preventDefault()
    const r = novoEventoPessoal({ titulo, data, inicio, minutos, notas, repete }, hoje, crypto.randomUUID())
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
      <label className="campo-inteiro">Repetir
        <select name="repetir" value={repete} onChange={(e) => setRepete(e.target.value)}>
          <option value="">Não repetir</option>
          {REPETICOES.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
        </select>
      </label>
      {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
      <button type="submit" className="campo-inteiro">Criar evento</button>
    </form>
  )
}

export function CalendarioPage({ hoje, carregar, abrirExterno, guardarFicheiro, guardarPessoais, google, uid, armazem, pedirPermissao, onMudou, dias }: Props) {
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

  const [ligado, setLigado] = useState(false)
  const [aLigar, setALigar] = useState(false)
  const [doGoogle, setDoGoogle] = useState<Evento[]>([])
  const [erroGoogle, setErroGoogle] = useState('')
  const [aApagar, setAApagar] = useState<string | null>(null)

  const [mesVisivel, setMesVisivel] = useState({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 })
  const [escolhido, setEscolhido] = useState(hoje)
  const [minutosAviso, setMinutosAviso] = useState(() => (armazem && uid ? lerMinutosAviso(armazem, uid) : 30))
  const [avisoPermissao, setAvisoPermissao] = useState('')
  const inicioMes = `${mesVisivel.ano}-${String(mesVisivel.mes + 1).padStart(2, '0')}-01`
  const fimMes = somarDias(inicioMes, new Date(mesVisivel.ano, mesVisivel.mes + 1, 0).getDate() + 6)
  const inicioVisivel = somarDias(inicioMes, -6)
  const de = inicioVisivel < hoje ? inicioVisivel : hoje
  const ate = fimMes > somarDias(hoje, 60) ? fimMes : somarDias(hoje, 60)

  useSyncExternalStore((dias ?? SEM_DIAS).subscribe, (dias ?? SEM_DIAS).version)
  useEffect(() => {
    if (dias) void dias.refresh(inicioVisivel, fimMes)
  }, [dias, inicioVisivel, fimMes])
  const ausencias = new Map<string, Ausencia>()
  for (const d of dias?.daysBetween(inicioVisivel, fimMes) ?? []) {
    const a = lerAusencia(d.dados)
    if (a) ausencias.set(d.data, a)
  }

  const atualizarGoogle = useCallback(async () => {
    if (!google) return
    try {
      setDoGoogle(lerEventosGoogle(await google.eventos(de, ate)))
      setErroGoogle('')
    } catch (e) {
      setErroGoogle(typeof e === 'string' ? e : 'Não foi possível ler o Google Calendar. Verifica a internet.')
    }
  }, [google, de, ate])

  useEffect(() => {
    if (!google) return
    let ativo = true
    google.estado().then((l) => {
      if (!ativo) return
      setLigado(l)
      if (l) void atualizarGoogle()
    }).catch(() => {})
    return () => { ativo = false }
  }, [google, atualizarGoogle])

  async function comGoogle(acao: () => Promise<unknown>): Promise<boolean> {
    try {
      await acao()
      setErroGoogle('')
      await atualizarGoogle()
      onMudou?.()
      return true
    } catch (e) {
      setErroGoogle(typeof e === 'string' ? e : 'O Google Calendar não aceitou o pedido. Tenta de novo.')
      return false
    }
  }

  async function ligar(id: string, segredo: string) {
    if (!google) return
    setALigar(true)
    setErroGoogle('')
    try {
      await google.ligar(id, segredo)
      setLigado(true)
      await atualizarGoogle()
    } catch (e) {
      setErroGoogle(typeof e === 'string' ? e : 'Não foi possível ligar ao Google.')
    } finally {
      setALigar(false)
    }
  }

  async function desligar() {
    if (!google) return
    await comGoogleSemLer(() => google.desligar())
    setLigado(false)
    setDoGoogle([])
  }
  async function comGoogleSemLer(acao: () => Promise<unknown>) {
    try { await acao() } catch (e) { setErroGoogle(typeof e === 'string' ? e : 'Não foi possível desligar.') }
  }

  const pessoais = config?.pessoais ?? []
  const locais = config ? recolherEventos(config.plano, config.preferencias, hoje, pessoais) : []
  const noGoogle = assinaturas(doGoogle)
  const eventos = juntarEventos(locais, doGoogle)

  function descarregarIcs() {
    guardarFicheiro('diario-de-vida.ics', gerarIcs(locais))
  }

  async function criarEvento(e: EventoPessoal): Promise<boolean> {
    if (!ligado || !google) return mudarPessoais([...pessoais, e])
    const fim = fimDoEvento(e.data, e.inicio, e.minutos)
    return comGoogle(() => google.criar(e.titulo, `${e.data}T${e.inicio}`, `${fim.data}T${fim.hora}`, e.notas))
  }

  async function mudarPessoais(novos: EventoPessoal[]): Promise<boolean> {
    setErroGuardar('')
    try {
      await guardarPessoais(novos)
      setConfig((c) => (c ? { ...c, pessoais: novos } : c))
      onMudou?.()
      return true
    } catch {
      setErroGuardar('Não foi possível guardar. Verifica a internet e tenta de novo.')
      return false
    }
  }

  const linhaEvento = (e: Evento) => (
                  <li className="sessao" key={`${e.tipo}-${e.id ?? `${e.data}-${e.inicio}`}`}>
                    <div className="item-nome">
                      <span>{e.titulo}</span>
                      <small>{formatarData(e.data)} · {e.inicio ? `${e.inicio} às ${e.fim}` : 'Dia inteiro'}{e.detalhes ? ` · ${e.detalhes}` : ''}</small>
                    </div>
                    {e.tipo === 'google' ? <span className="quantidade">Google</span> : jaNoGoogle(e, noGoogle) ? <small>Já no Google</small> : <button type="button" className="secundario" aria-label={`Adicionar ${e.titulo} de ${formatarData(e.data)} ao Google Calendar`} onClick={() => void (ligado && google ? comGoogle(() => google.criar(e.titulo, `${e.data}T${e.inicio}`, `${e.dataFim}T${e.fim}`, e.detalhes)) : abrirExterno(urlGoogle(e)))}>Google Calendar</button>}
                    {e.tipo === 'google' && google && e.id ? (
                      aApagar === e.id ? (
                        <>
                          <button type="button" className="secundario" onClick={() => { const id = e.id!; setAApagar(null); void comGoogle(() => google.apagar(id)) }}>Apagar do Google</button>
                          <button type="button" className="secundario" onClick={() => setAApagar(null)}>Não</button>
                        </>
                      ) : <button type="button" className="remover" aria-label={`Apagar ${e.titulo} do Google Calendar`} onClick={() => setAApagar(e.id!)}>×</button>
                    ) : null}
                    {e.tipo === 'pessoal' ? (
                      <button type="button" className="remover" aria-label={`Apagar ${e.titulo}`} onClick={() => void mudarPessoais(pessoais.filter((p) => p.id !== e.id))}>×</button>
                    ) : null}
                  </li>
  )

  // na grelha contam também os eventos pessoais já passados, e cada evento aparece uma só vez
  const passados = pessoais.filter((p) => p.data < hoje).flatMap((p) => recolherEventos(null, null, p.data, [p]))
  const naGrelha = [...passados, ...eventos].filter((e) => e.tipo === 'google' || !jaNoGoogle(e, noGoogle))
  const doDia = naGrelha.filter((e) => e.data === escolhido)

  function mudarMes(delta: number) {
    const d = new Date(mesVisivel.ano, mesVisivel.mes + delta, 1)
    setMesVisivel({ ano: d.getFullYear(), mes: d.getMonth() })
  }

  async function mudarAviso(minutos: number) {
    setMinutosAviso(minutos)
    if (armazem && uid) guardarMinutosAviso(armazem, uid, minutos)
    onMudou?.()
    if (minutos > 0 && pedirPermissao && !(await pedirPermissao())) {
      setAvisoPermissao('O Windows não autorizou notificações. Sem isso, os avisos não aparecem.')
    } else {
      setAvisoPermissao('')
    }
  }

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Calendário</h2>
        {locais.length ? (
          <button type="button" className="secundario" onClick={descarregarIcs}>Descarregar calendário (.ics)</button>
        ) : null}
      </div>
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      {erroGuardar ? <p role="alert" className="erro">{erroGuardar}</p> : null}
      {erroGoogle ? <p role="alert" className="erro">{erroGoogle}</p> : null}
      <div className="dia-colunas">
        <main className="dia-principal">
          <section className="cartao">
            <MesCalendario
              ano={mesVisivel.ano}
              mes={mesVisivel.mes}
              hoje={hoje}
              escolhido={escolhido}
              eventos={naGrelha}
              ausencias={ausencias}
              onEscolher={setEscolhido}
              onMudarMes={mudarMes}
              onHoje={() => {
                setMesVisivel({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 })
                setEscolhido(hoje)
              }}
            />
            <h4>{formatarData(escolhido)}</h4>
            {doDia.length ? <ul>{doDia.map(linhaEvento)}</ul> : <p className="vazio">Sem eventos neste dia.</p>}
          </section>
          <section className="cartao">
            <h3>Próximos eventos</h3>
            {!erro && !config ? <p role="status" className="vazio">A carregar…</p> : null}
            {config && !eventos.length ? <p className="vazio">Ainda não há eventos. Cria o primeiro aqui ao lado.</p> : null}
            {eventos.length ? (
              <ul>{eventos.filter((e) => e.data !== escolhido).map(linhaEvento)}</ul>
            ) : null}
          </section>
        </main>
        <aside className="dia-lateral coluna-larga" aria-label="Novo evento">
          {google ? <LigarGoogle ligado={ligado} aLigar={aLigar} onLigar={(i, seg) => void ligar(i, seg)} onDesligar={() => void desligar()} /> : null}
          {armazem && uid ? (
            <section className="cartao">
              <h3>Avisos</h3>
              <label>Avisar antes de cada evento
                <select name="aviso-eventos" value={minutosAviso} onChange={(e) => void mudarAviso(Number(e.target.value))}>
                  {OPCOES_AVISO.map((o) => <option key={o.minutos} value={o.minutos}>{o.nome}</option>)}
                </select>
              </label>
              {avisoPermissao ? <p role="alert" className="erro">{avisoPermissao}</p> : null}
              <p className="detalhe">Vale para os teus eventos e os do Google, com a app aberta ou junto ao relógio. Com o computador desligado não há aviso aqui; no telemóvel, ficam os lembretes do Google Calendar.</p>
            </section>
          ) : null}
          <section className="cartao">
            <h3>Novo evento</h3>
            {config ? <FormEvento hoje={hoje} onCriar={criarEvento} /> : null}
          </section>
        </aside>
      </div>
    </div>
  )
}
