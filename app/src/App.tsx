import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { LoginForm } from './auth/LoginForm'
import { CalendarioPage, type ConfigCalendario } from './calendario/CalendarioPage'
import { validarPessoais } from './calendario/calendario'
import { ComprasPage } from './compras/ComprasPage'
import { AparenciaCard } from './conta/AparenciaCard'
import { ArranqueCard } from './conta/ArranqueCard'
import { guardarUltimaPagina, lerUltimaPagina } from './conta/aparencia'
import { ContaPage, type ContaApi } from './conta/ContaPage'
import { MascoteCompanheiro, MascoteEditor } from './mascote/MascoteCard'
import { armazemDaConta, ligarConta } from './mascote/mascote'
import { lerPerfil } from './conta/conta'
import { criarListaStore, importarLinhas, mesDe, porComprar, repor } from './compras/lista'
import { apiPartilha, remoteLista } from './compras/listaSupabase'
import { LembretesCard } from './lembretes/LembretesCard'
import { guardarEnviados, lembretesDevidos, lerEnviados, lerPrefs, type Prefs } from './lembretes/lembretes'
import { googleCalendar, abrirExterno, arranqueAtivo, arranqueDefinir, cofreFinancas, guardarFicheiro, lerPaginaProduto, claudeLocal, notificar, pedirPermissaoNotificacoes, transporteOllama } from './lib/sistema'
import { Paleta } from './paleta/Paleta'
import { recolherItens, type Destino, type ItemPaleta } from './paleta/pesquisa'
import { RankingPage, type LinhaRanking } from './ranking/RankingPage'
import { SUPABASE_PUBLISHABLE_KEY, supabase } from './lib/supabase'
import { criarConta, entrar, pedirRecuperacao, sair, useSession } from './auth/useSession'
import { pesquisarAlimentos } from './dados/alimentos'
import { procurarNoTauri, useAtualizacao } from './lib/atualizacoes'
import { avisoEvitarParaIa, ementaDoDia, nomesEvitar } from './compras/ementa'
import { registarGasto as registarGastoNaDespensa } from './ia/gastosChat'
import { avisosDevidos, guardarAvisados, lerAvisados, lerMinutosAviso } from './calendario/avisosEventos'
import { recolherEventos, type Evento } from './calendario/calendario'
import { lerEventosGoogle } from './calendario/googleCalendar'
import { remoteFinancas } from './financas/financasSupabase'
import { analisarGastos, gastoEntre } from './financas/analise'
import { prazosProximos } from './financas/emprestimos'
import { balancoDevido, contextoDaSemana } from './estatisticas/balanco'
import { descricaoSessao, gravarDia, lerPlano } from './passadeira/passadeira'
import { contarPorRever, normalizarEstado } from './financas/movimentos'
import { DiaPage } from './dados/DiaPage'
import { PainelHoje, type DadosPainel } from './dados/PainelHoje'
import { TempoCard } from './tempo/TempoCard'
import { lerLocal, pedirTempo, procurarLocais, type Local } from './tempo/tempo'
import { TempoLocalCard } from './tempo/TempoLocalCard'
import { createDayStore } from './dados/dayStore'
import { remoteSupabase } from './dados/remoteSupabase'
import { lerFavoritas } from './dados/refeicoes'
import { EXEMPLOS_REGISTO, prepararRegisto } from './dados/registoTexto'
import { ouvirRegistos } from './lib/canalRegisto'
import { dataLocal, somarDias } from './dados/resumoDia'
import { EstatisticasPage } from './estatisticas/EstatisticasPage'
import { FinancasPage } from './financas/FinancasPage'
import { SubmenuFinancas, type ParteFinancas } from './financas/SubmenuFinancas'
import { lerTextoDoPdf } from './financas/pdfTexto'
import { ChatPage } from './ia/ChatPage'
import { calcularCalorias } from './ia/ia'
import { IaCard } from './ia/IaCard'
import { criarIaLocal, criarPedirIa, lerModo } from './ia/iaLocal'
import { pedirIaSupabase } from './ia/iaSupabase'
import { TemasPage } from './temas/TemasPage'
import { TrabalhoPage } from './dados/TrabalhoPage'
import { temasSupabase } from './temas/temasSupabase'
import { ReceitasPage } from './receitas/ReceitasPage'
import { receitasSupabase } from './receitas/receitasSupabase'
import { NutricionistaPage } from './nutricionista/NutricionistaPage'
import { nutricionistaSupabase } from './nutricionista/nutricionistaSupabase'
import { SubmenuCasa } from './compras/SubmenuCasa'
import { partesCasa, type ParteCasa } from './compras/partesCasa'
import { guardarApagaoAtivo, lerApagaoAtivo } from './compras/apagao'
import { ApagaoCard } from './conta/ApagaoCard'
import { PrendasCard } from './conta/PrendasCard'
import { guardarPrendasAtivo, lerPrendasAtivo } from './compras/prendas'
import { ClaudeCard } from './conta/ClaudeCard'
import { guardarClaudeLigado, lerClaudeLigado } from './compras/claudePrecos'
import { PassadeiraPage } from './passadeira/PassadeiraPage'
import { carregarPlano, gravarPlano } from './passadeira/planoSupabase'

type Pagina = 'dia' | 'trabalho' | 'temas' | 'nutricionista' | 'passadeira' | 'estatisticas' | 'financas' | 'compras' | 'calendario' | 'chat' | 'ranking' | 'conta'

const SEPARADORES: { id: Pagina; nome: string }[] = [
  { id: 'dia', nome: 'Dia' },
  { id: 'trabalho', nome: 'Trabalho' },
  { id: 'temas', nome: 'Temas' },
  { id: 'nutricionista', nome: 'Nutricionista' },
  { id: 'passadeira', nome: 'Passadeira' },
  { id: 'estatisticas', nome: 'Estatísticas' },
  { id: 'financas', nome: 'Finanças' },
  { id: 'compras', nome: 'Casa' },
  { id: 'calendario', nome: 'Calendário' },
  { id: 'chat', nome: 'Chat IA' },
  { id: 'ranking', nome: 'Treino de cada um' },
  { id: 'conta', nome: 'Conta' },
]

async function pedirRanking(metrica: string, periodo: string): Promise<LinhaRanking[]> {
  const { data, error } = await supabase.rpc('ranking', { p_metrica: metrica, p_periodo: periodo })
  if (error) throw new Error(error.message)
  return ((data ?? []) as LinhaRanking[]).map((l) => ({ ...l, valor: Number(l.valor) || 0 }))
}

const VERIFICAR_LEMBRETES_MS = 30_000

// A escolha fica em cada computador, porque cada um tem o seu Ollama.
// Os dados do banco usam sempre só o modelo local, mesmo com a alternativa online ligada.
const pedirIaLocal = criarIaLocal(transporteOllama, window.localStorage)
const pedirIa = criarPedirIa(pedirIaLocal, pedirIaSupabase, () => lerModo(window.localStorage))

function calcularKcal(nome: string) {
  return calcularCalorias(nome, pedirIa, window.localStorage)
}

function horaAgora() {
  return new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
}

function copiarTexto(texto: string): Promise<void> {
  return navigator.clipboard.writeText(texto)
}

export default function App() {
  const session = useSession()
  const [pagina, setPagina] = useState<Pagina>(() => lerUltimaPagina(window.localStorage, SEPARADORES.map((s) => s.id), 'dia'))
  const [parteFinancas, setParteFinancas] = useState<ParteFinancas>('geral')
  const [parteCasa, setParteCasa] = useState<ParteCasa>('lista')
  const [apagaoAtivo, setApagaoAtivo] = useState(() => lerApagaoAtivo(window.localStorage))
  // as Prendas de Natal ligam-se por conta: cada um decide se as quer ver
  const [prendasMudou, setPrendasMudou] = useState(0)
  // o Claude Code só existe em alguns computadores; ligá-lo é por conta
  const [claudeExiste, setClaudeExiste] = useState(false)
  const [, setClaudeMudou] = useState(0)
  useEffect(() => {
    claudeLocal.disponivel().then(setClaudeExiste, () => setClaudeExiste(false))
  }, [])
  const [paletaAberta, setPaletaAberta] = useState(false)
  const [irParaDia, setIrParaDia] = useState<{ data: string; n: number } | null>(null)
  const [pesquisaFinancas, setPesquisaFinancas] = useState<{ texto: string; n: number } | null>(null)
  // atualiza ao abrir a secção: a app pode ficar aberta de um dia para o outro
  const [hoje, setHoje] = useState(() => dataLocal(new Date()))
  const uid = session?.user.id
  const prendasAtivo = useMemo(() => (uid ? lerPrendasAtivo(window.localStorage, uid) : false), [uid, prendasMudou])
  // Só procura versões novas com sessão: o espaço das versões é privado
  const procurarVersao = useMemo(() => (uid ? procurarNoTauri(async () => (await supabase.auth.getSession()).data.session?.access_token ?? null, SUPABASE_PUBLISHABLE_KEY) : null), [uid])
  const atualizacao = useAtualizacao(procurarVersao)
  const store = useMemo(
    () => (uid ? createDayStore({ remote: remoteSupabase, storage: window.localStorage, uid }) : null),
    [uid],
  )

  // O que ficou por enviar (app fechada, rede em baixo) segue ao abrir, ao voltar à janela
  // e quando a ligação volta, em qualquer página — antes só o Dia o fazia.
  useEffect(() => {
    if (!store) return
    const enviar = () => {
      if (document.visibilityState === 'visible' && store.pendingCount() > 0) void store.retry()
    }
    enviar()
    window.addEventListener('focus', enviar)
    window.addEventListener('online', enviar)
    document.addEventListener('visibilitychange', enviar)
    return () => {
      window.removeEventListener('focus', enviar)
      window.removeEventListener('online', enviar)
      document.removeEventListener('visibilitychange', enviar)
    }
  }, [store])

  const lista = useMemo(() => (uid ? criarListaStore(remoteLista(uid), window.localStorage, uid) : null), [uid])
  // o número ao lado de Casa tem de estar certo mesmo antes de se abrir a secção
  const subscreverLista = useCallback((f: () => void) => lista?.subscrever(f) ?? (() => {}), [lista])
  // A lista inteira, para o Dia voltar a desenhar quando a ementa chega da nuvem.
  const listaAtual = useSyncExternalStore(subscreverLista, () => lista?.obter() ?? null)
  const numeroPorComprar = useSyncExternalStore(subscreverLista, () => (lista ? porComprar(lista.obter(), hoje.slice(0, 7)) : 0))
  useEffect(() => {
    if (!lista) return
    void lista.carregar()
    // ao voltar à janela, traz o que a outra pessoa tiver mudado
    const voltou = () => void lista.carregar()
    window.addEventListener('focus', voltou)
    return () => window.removeEventListener('focus', voltou)
  }, [lista])
  const configCalendario = useMemo(() => async (): Promise<ConfigCalendario> => {
    const { data, error } = await supabase.from('diario_perfil').select('config').eq('user_id', uid ?? '').maybeSingle()
    if (error) throw new Error(error.message)
    const c = (data?.config ?? {}) as { treadmillPlan?: { text?: unknown }; reminders?: ConfigCalendario['preferencias']; eventosCalendario?: unknown }
    return { plano: typeof c.treadmillPlan?.text === 'string' ? c.treadmillPlan.text : null, preferencias: c.reminders ?? null, pessoais: validarPessoais(c.eventosCalendario) }
  }, [uid])
  const googleApi = useMemo(() => (uid ? googleCalendar(uid) : undefined), [uid])
  const contaApi = useMemo<ContaApi>(() => ({
    async lerConfig() {
      const { data, error } = await supabase.from('diario_perfil').select('config').eq('user_id', uid ?? '').maybeSingle()
      if (error) throw new Error(error.message)
      return data?.config ?? {}
    },
    async gravarPerfil(perfil) {
      const { error } = await supabase.rpc('merge_config', { p_patch: { perfil } })
      if (error) throw new Error(error.message)
      setConfig((c: unknown) => ({ ...(c as object | null), perfil }))
    },
    async alterarPalavraPasse(nova) {
      const { error } = await supabase.auth.updateUser({ password: nova })
      if (error) throw error
    },
    guardarFicheiro,
  }), [uid])
  const [config, setConfig] = useState<unknown>(null)
  const [modoIa, setModoIa] = useState(() => lerModo(window.localStorage))
  const [podeVerRanking, setPodeVerRanking] = useState(false)
  const prefs: Prefs = useMemo(() => lerPrefs(config), [config])

  // o gato é de cada conta: fica guardado na conta e neste computador
  const armazemMascote = useMemo(() => (uid ? armazemDaConta(window.localStorage, uid) : window.localStorage), [uid])
  const configPronta = config !== null
  const configAtual = useRef<unknown>(null)
  configAtual.current = config
  useEffect(() => {
    if (!uid || !configPronta) return
    const remoto = (configAtual.current as { mascote?: unknown } | null)?.mascote
    return ligarConta(armazemMascote, remoto, async (mascote) => {
      const { error } = await supabase.rpc('merge_config', { p_patch: { mascote } })
      if (error) console.error('Mascote:', error.message)
    })
  }, [uid, configPronta, armazemMascote])

  useEffect(() => {
    if (!uid) return
    let ativo = true
    void contaApi.lerConfig().then((c) => {
      if (ativo) setConfig(c)
    }).catch(() => {
      // sem rede: os lembretes ficam desligados até voltar a carregar
    })
    void Promise.all([
      supabase.from('admins').select('user_id').eq('user_id', uid).maybeSingle(),
      supabase.from('competicao_participantes').select('ativo').eq('user_id', uid).maybeSingle(),
    ]).then(([adm, par]) => {
      if (ativo) setPodeVerRanking(!!adm.data || !!par.data?.ativo)
    })
    return () => {
      ativo = false
    }
  }, [uid, contaApi])

  useEffect(() => {
    if (!uid || !store || !prefs.enabled) return
    const verificar = () => {
      const agora = new Date()
      const dia = dataLocal(agora)
      const plano = (config as { treadmillPlan?: { text?: unknown } } | null)?.treadmillPlan?.text
      const enviados = lerEnviados(window.localStorage, uid, dia)
      const devidos = lembretesDevidos(prefs, agora, dia, store.getDay(dia), typeof plano === 'string' ? plano : null, enviados)
      const chaveBalanco = `dv2:${uid}:balanco-avisado`
      if (balancoDevido(agora, window.localStorage.getItem(chaveBalanco))) {
        window.localStorage.setItem(chaveBalanco, dia)
        notificar('Balanço da semana', 'Já está pronto, nas Estatísticas.')
      }
      if (!devidos.length) return
      devidos.forEach((l) => notificar(l.titulo, l.corpo))
      guardarEnviados(window.localStorage, uid, dia, [...enviados, ...devidos.map((l) => l.id)])
    }
    verificar()
    const t = setInterval(verificar, VERIFICAR_LEMBRETES_MS)
    return () => clearInterval(t)
  }, [uid, store, prefs, config])

  // Avisos dos eventos: funcionam com a app junto ao relógio, em qualquer secção
  const eventosAviso = useRef<Evento[]>([])
  const atualizarEventosAviso = useCallback(async () => {
    if (!uid) return
    const dia = dataLocal(new Date())
    try {
      const c = await configCalendario()
      let doGoogle: Evento[] = []
      if (googleApi && await googleApi.estado().catch(() => false)) {
        doGoogle = lerEventosGoogle(await googleApi.eventos(dia, somarDias(dia, 2)).catch(() => ''))
      }
      eventosAviso.current = [...recolherEventos(null, null, dia, c.pessoais ?? []), ...doGoogle]
    } catch {
      // sem rede: fica a última lista conhecida
    }
  }, [uid, configCalendario, googleApi])

  useEffect(() => {
    if (!uid) return
    const verificar = () => {
      const minutos = lerMinutosAviso(window.localStorage, uid)
      const enviados = lerAvisados(window.localStorage, uid)
      const devidos = avisosDevidos(eventosAviso.current, new Date(), minutos, enviados)
      if (!devidos.length) return
      devidos.forEach((a) => notificar(a.titulo, a.corpo))
      guardarAvisados(window.localStorage, uid, [...enviados, ...devidos.map((a) => a.id)])
    }
    const buscar = () => void atualizarEventosAviso().then(verificar)
    buscar()
    const t1 = setInterval(verificar, 60_000)
    const t2 = setInterval(buscar, 15 * 60_000)
    window.addEventListener('focus', buscar)
    return () => {
      clearInterval(t1)
      clearInterval(t2)
      window.removeEventListener('focus', buscar)
    }
  }, [uid, atualizarEventosAviso])

  // O atalho do Windows pede aqui, porque esta janela é a dona da fila de envio.
  useEffect(() => {
    if (!store) return
    let ultimo: { dia: string; antes: Record<string, unknown>; descricao: string } | null = null
    return ouvirRegistos((texto) => {
      const dia = dataLocal(new Date())
      const r = prepararRegisto(store.getDay(dia), texto, horaAgora())
      if (!r) return { ok: false, mensagem: `Não percebi. Experimenta: ${EXEMPLOS_REGISTO}` }
      gravarDia(store, dia, r.patch)
      ultimo = { dia, antes: r.antes, descricao: r.descricao }
      return { ok: true, mensagem: `Registado: ${r.descricao}.` }
    }, () => {
      if (!ultimo) return { ok: false, mensagem: 'Não há nada para anular.' }
      gravarDia(store, ultimo.dia, ultimo.antes)
      const mensagem = `Anulado: ${ultimo.descricao}.`
      ultimo = null
      return { ok: false, mensagem }
    })
  }, [store])

  const plano = useMemo(() => () => (uid ? carregarPlano(uid, window.localStorage) : Promise.resolve(null)), [uid])
  const [sincronizacao, setSincronizacao] = useState('')

  // A app guarda sozinha. Isto força o envio do que ficou pendente e traz o que mudou noutro computador.
  async function atualizarTudo() {
    if (!store) return
    setSincronizacao('A atualizar…')
    try {
      await store.retry()
      await store.refresh(somarDias(dataLocal(new Date()), -60), dataLocal(new Date()))
      await lista?.carregar()
      await contaApi.lerConfig().then(setConfig).catch(() => undefined)
    } catch (e) {
      console.error('Atualizar:', e)
      setSincronizacao('Não foi possível atualizar agora. O que escreveste continua guardado neste computador.')
      return
    }
    const hora = new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
    const diaPendente = store.pendingCount() > 0
    const listaPendente = lista?.estado() === 'porEnviar'
    if (!diaPendente && !listaPendente) return setSincronizacao(`Tudo guardado às ${hora}`)
    const semRede = !navigator.onLine || (diaPendente && store.status() === 'offline')
    const erro = diaPendente ? store.lastError() : null
    setSincronizacao(semRede
      ? 'Sem ligação. Fica guardado neste computador e envio quando ela voltar.'
      : `Não consegui enviar ${diaPendente ? 'o registo do dia' : 'a lista de compras'}${erro ? ` (${erro})` : ''}. Fica guardado neste computador e tento de novo.`)
  }

  // A janela pode ficar escondida junto ao relógio durante dias: a data não pode ficar parada.
  useEffect(() => {
    const acertar = () => setHoje(dataLocal(new Date()))
    const t = setInterval(acertar, 60_000)
    window.addEventListener('focus', acertar)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', acertar)
    }
  }, [])

  function escolherParte(p: ParteFinancas) {
    setParteFinancas(p)
    window.scrollTo(0, 0)
  }

  function mudarApagao(ativo: boolean) {
    guardarApagaoAtivo(window.localStorage, ativo)
    setApagaoAtivo(ativo)
    if (!ativo && parteCasa === 'apagao') setParteCasa('lista')
  }

  function mudarPrendas(ativo: boolean) {
    if (!uid) return
    guardarPrendasAtivo(window.localStorage, uid, ativo)
    setPrendasMudou((n) => n + 1)
    if (!ativo && parteCasa === 'prendas') setParteCasa('lista')
  }

  function escolherParteCasa(p: ParteCasa) {
    setParteCasa(p)
    window.scrollTo(0, 0)
  }

  // vai à Conta e desce até à personalização do mascote
  function abrirMascote() {
    abrir('conta')
    setTimeout(() => document.getElementById('mascote-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
  }

  function abrir(p: Pagina) {
    setHoje(dataLocal(new Date()))
    setPagina(p)
    guardarUltimaPagina(window.localStorage, p)
    setPesquisaFinancas(null)
    setParteFinancas('geral')
    setParteCasa('lista')
    window.scrollTo(0, 0)
  }

  function irPara(d: Destino) {
    setPaletaAberta(false)
    abrir(d.pagina as Pagina)
    if (d.parte) setParteFinancas(d.parte as ParteFinancas)
    if (d.data) setIrParaDia({ data: d.data, n: Date.now() })
    setPesquisaFinancas(d.texto ? { texto: d.texto, n: Date.now() } : null)
  }

  const localTempo = lerLocal(config)
  const carregarTempo = useCallback(() => pedirTempo(localTempo), [localTempo.latitude, localTempo.longitude])
  const guardarLocalTempo = async (tempoLocal: Local) => {
    const { error } = await supabase.rpc('merge_config', { p_patch: { tempoLocal } })
    if (error) throw new Error(error.message)
    setConfig((c: unknown) => ({ ...(c as object | null), tempoLocal }))
  }
  const carregarPainel = useCallback(async (): Promise<DadosPainel> => {
    const agora = dataLocal(new Date())
    const [c, cofre] = await Promise.all([
      configCalendario().catch(() => null),
      uid ? cofreFinancas.ler(uid).catch(() => null) : null,
    ])
    await atualizarEventosAviso()
    const estadoFin = cofre ? normalizarEstado(cofre) : null
    const analise = estadoFin ? analisarGastos(estadoFin, agora) : null
    return {
      eventos: [
        ...(c ? recolherEventos(c.plano, c.preferencias, agora, c.pessoais ?? []) : []),
        ...eventosAviso.current.filter((e) => e.tipo === 'google'),
      ].sort((a, b) => a.inicio.localeCompare(b.inicio)),
      gastoMes: analise?.gasto ?? null,
      previsao: analise?.previsao ?? null,
      alertas: analise?.alertas.length ?? 0,
      prazos: estadoFin?.orcamento ? prazosProximos(estadoFin.orcamento.cobrancas, agora) : 0,
      porRever: estadoFin ? contarPorRever(estadoFin) : 0,
    }
  }, [uid, configCalendario, atualizarEventosAviso])

  const seccoesVisiveis = SEPARADORES.filter((s) => s.id !== 'ranking' || podeVerRanking)

  const recolherPaleta = useCallback(async (): Promise<ItemPaleta[]> => {
    if (!uid || !store) return []
    const agora = dataLocal(new Date())
    const [config, cofre] = await Promise.all([
      configCalendario().catch(() => null),
      // só leitura: se o cofre não abrir, a pesquisa continua sem os movimentos
      cofreFinancas.ler(uid).catch(() => null),
    ])
    return recolherItens({
      dias: store.daysBetween('2000-01-01', agora),
      lista: lista?.obter(),
      mes: agora.slice(0, 7),
      eventos: [
        ...(config ? recolherEventos(config.plano, config.preferencias, agora, config.pessoais ?? []) : []),
        ...eventosAviso.current.filter((e) => e.tipo === 'google'),
      ],
      movimentos: cofre ? normalizarEstado(cofre).movimentos : [],
    })
  }, [uid, store, lista, configCalendario])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (!session || !e.ctrlKey || e.altKey) return
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletaAberta((a) => !a)
        return
      }
      const n = Number(e.key)
      if (n >= 1 && n <= seccoesVisiveis.length) {
        e.preventDefault()
        abrir(seccoesVisiveis[n - 1].id)
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  if (session === undefined) return <main className="centro" aria-busy="true" />
  if (!session || !store) {
    return (
      <main className="centro">
        <LoginForm onEntrar={entrar} onCriarConta={criarConta} onRecuperar={pedirRecuperacao} />
      </main>
    )
  }

  return (
    <div className="shell">
      <nav className="lateral" aria-label="Secções">
        <h1 className="marca">Diário de Vida</h1>
        <button type="button" className="lateral-procurar" onClick={() => setPaletaAberta(true)}>Procurar <kbd>Ctrl K</kbd></button>
        {seccoesVisiveis.filter((s) => s.id !== 'conta').map((s) => s.id === 'trabalho' ? (
          // Trabalho fica como subsecção do Dia
          <div key={s.id} className="lateral-sub" role="group" aria-label="Partes do Dia">
            <button type="button" className="lateral-item" aria-current={pagina === 'trabalho' ? 'page' : undefined} onClick={() => abrir('trabalho')}>{s.nome}</button>
          </div>
        ) : (
          <Fragment key={s.id}>
            <button type="button" className="lateral-item" aria-current={pagina === s.id && s.id !== 'compras' && (s.id !== 'financas' || parteFinancas === 'geral') ? 'page' : undefined} aria-expanded={s.id === 'financas' || s.id === 'compras' ? pagina === s.id : undefined} onClick={() => abrir(s.id)}>{s.nome}{s.id === 'compras' && numeroPorComprar > 0 ? <span className="lateral-numero" aria-label={`${numeroPorComprar} por comprar`}>{numeroPorComprar}</span> : null}</button>
            {s.id === 'financas' && pagina === 'financas' ? <SubmenuFinancas parte={parteFinancas} onEscolher={escolherParte} /> : null}
            {s.id === 'compras' && pagina === 'compras' ? <SubmenuCasa parte={parteCasa} partes={partesCasa({ receitas: true, partilha: true, apagao: apagaoAtivo, prendas: prendasAtivo })} onEscolher={escolherParteCasa} /> : null}
          </Fragment>
        ))}
        <div className="lateral-fim">
          <button type="button" className="lateral-item" onClick={() => void atualizarTudo()}>Atualizar e guardar</button>
          <small role="status" className="lateral-estado">{sincronizacao}</small>
          {atualizacao.estado.fase === 'pronta' ? <button type="button" className="lateral-atualizar" onClick={() => void atualizacao.instalarAgora()}>Versão nova pronta · reiniciar</button> : null}
          {atualizacao.estado.fase === 'a-instalar' ? <small role="status" className="lateral-estado">A instalar a versão nova…</small> : null}
          {atualizacao.estado.fase === 'erro' ? <small role="alert" className="lateral-estado estado-error">A versão nova não instalou: {atualizacao.estado.mensagem}</small> : null}
          <button type="button" className="lateral-item" aria-current={pagina === 'conta' ? 'page' : undefined} onClick={() => abrir('conta')}>Conta</button>
          <button type="button" className="lateral-item" onClick={() => void sair()}>Terminar sessão</button>
        </div>
      </nav>
      <main className="conteudo">
        {pagina === 'dia' ? (
          <DiaPage
            store={store}
            irPara={irParaDia}
            metaKcal={lerPerfil(config).metaKcal}
            favoritas={lerFavoritas((config as { refeicoesFavoritas?: unknown } | null)?.refeicoesFavoritas)}
            onFavoritas={(refeicoesFavoritas) => {
              setConfig((c: unknown) => ({ ...(c as object | null), refeicoesFavoritas }))
              void supabase.rpc('merge_config', { p_patch: { refeicoesFavoritas } }).then(({ error }) => {
                if (error) console.error('Favoritas:', error.message)
              })
            }}
            painelHoje={<><TempoCard hoje={hoje} local={localTempo.nome} carregar={carregarTempo} /><PainelHoje hoje={hoje} porComprar={numeroPorComprar} carregar={carregarPainel} onAbrir={abrir} /></>}
            carregarPlano={plano}
            ementaDe={(d) => ementaDoDia(listaAtual, d)}
            calcularKcal={calcularKcal} pesquisarAlimento={(termo) => pesquisarAlimentos(termo, lerPaginaProduto)} />
        ) : pagina === 'trabalho' ? (
          <TrabalhoPage store={store} hoje={hoje} />
        ) : pagina === 'temas' ? (
          <TemasPage api={temasSupabase} hoje={hoje} uid={session.user.id} />
        ) : pagina === 'nutricionista' ? (
          <NutricionistaPage api={nutricionistaSupabase} hoje={hoje} />
        ) : pagina === 'passadeira' ? (
          <PassadeiraPage
            uid={session.user.id}
            store={store}
            hoje={hoje}
            carregarPlano={plano}
            pedir={pedirIa}
            guardarPlano={async (texto) => {
              await gravarPlano(session.user.id, window.localStorage, texto)
              setConfig((c: unknown) => ({ ...(c as object | null), treadmillPlan: { text: texto, at: Date.now() } }))
            }}
          />
        ) : pagina === 'estatisticas' ? (
          <EstatisticasPage
            store={store}
            hoje={hoje}
            metaKcal={lerPerfil(config).metaKcal}
            pedirLocal={pedirIaLocal}
            gastosEntre={async (de, ate) => {
              const c = await cofreFinancas.ler(session.user.id)
              return c ? gastoEntre(normalizarEstado(c), de, ate) : null
            }}
          />
        ) : pagina === 'financas' ? (
          <FinancasPage key={pesquisaFinancas?.n ?? 'financas'} pesquisa={pesquisaFinancas} remoto={remoteFinancas} copiar={copiarTexto} parte={parteFinancas} uid={session.user.id} cofre={cofreFinancas} armazemAntigo={window.localStorage} lerPdf={lerTextoDoPdf} pedirLocal={pedirIaLocal} guardarFicheiro={guardarFicheiro} />
        ) : pagina === 'compras' && lista ? (
          <ComprasPage store={lista} hoje={hoje} copiar={copiarTexto} guardarFicheiro={guardarFicheiro} uid={session.user.id} armazem={window.localStorage} pedirLocal={pedirIaLocal} lerPagina={lerPaginaProduto} partilha={apiPartilha} painel={parteCasa} onPainel={escolherParteCasa} receitas={(evitar: string[]) => <ReceitasPage api={receitasSupabase} uid={session.user.id} titulo={false} evitar={evitar} />} listarReceitas={receitasSupabase.listar} calcularKcal={calcularKcal} apagao={apagaoAtivo} prendas={prendasAtivo} claude={claudeExiste && lerClaudeLigado(window.localStorage, session.user.id) ? claudeLocal : null} />
        ) : pagina === 'conta' ? (
          <ContaPage
            store={store}
            hoje={hoje}
            email={session.user.email ?? ''}
            horaAgora={horaAgora}
            api={contaApi}
            topo={<MascoteEditor storage={armazemMascote} />}
            extra={(
              <>
              <AparenciaCard storage={window.localStorage} />
              <ArranqueCard ler={arranqueAtivo} definir={arranqueDefinir} />
              <TempoLocalCard atual={localTempo} procurar={procurarLocais} onGuardar={guardarLocalTempo} />
              <ApagaoCard ativo={apagaoAtivo} onMudar={mudarApagao} />
              <PrendasCard ativo={prendasAtivo} hoje={hoje} onMudar={mudarPrendas} />
              {claudeExiste ? <ClaudeCard ligado={lerClaudeLigado(window.localStorage, session.user.id)} onMudar={(v) => { guardarClaudeLigado(window.localStorage, session.user.id, v); setClaudeMudou((n) => n + 1) }} /> : null}
              <IaCard transporte={transporteOllama} storage={window.localStorage} onMudarModo={setModoIa} />
              <LembretesCard
                key={config === null ? 'a-carregar' : 'pronto'}
                inicial={prefs}
                pedirPermissao={pedirPermissaoNotificacoes}
                onGuardar={async (p) => {
                  const { error } = await supabase.rpc('merge_config', { p_patch: { reminders: p } })
                  if (error) throw new Error(error.message)
                  setConfig({ ...(config as object | null), reminders: p })
                }}
              />
              </>
            )}
          />
        ) : pagina === 'ranking' ? (
          <RankingPage pedir={pedirRanking} />
        ) : pagina === 'calendario' ? (
          <CalendarioPage
            hoje={hoje}
            carregar={configCalendario}
            google={googleApi}
            uid={session.user.id}
            armazem={window.localStorage}
            pedirPermissao={pedirPermissaoNotificacoes}
            onMudou={() => void atualizarEventosAviso()}
            dias={store ?? undefined}
            abrirExterno={abrirExterno}
            guardarFicheiro={guardarFicheiro}
            guardarPessoais={async (eventos) => {
              const { error } = await supabase.rpc('merge_config', { p_patch: { eventosCalendario: eventos } })
              if (error) throw new Error(error.message)
            }}
          />
        ) : (
          <ChatPage
            uid={session.user.id}
            storage={window.localStorage}
            pedir={pedirIa}
            aviso={modoIa === 'local'
              ? 'A conversa fica neste computador: o modelo corre aqui e nada segue para serviços de IA externos.'
              : 'A conversa usa o modelo deste computador. Se falhar, as mensagens e os totais de saúde da semana seguem para um serviço de IA externo. Os dados do banco nunca seguem.'}
            contexto={() => {
              const agora = dataLocal(new Date())
              const perfil = lerPerfil(config)
              const textoPlano = (config as { treadmillPlan?: { text?: unknown } } | null)?.treadmillPlan?.text
              const sessao = typeof textoPlano === 'string' ? lerPlano(textoPlano, agora).find((s) => s.data >= agora && !s.descanso) : undefined
              return contextoDaSemana(store.daysBetween(somarDias(agora, -13), agora), agora, store.getDay(agora), { metaKcal: perfil.metaKcal, pesoObjetivo: perfil.pesoObjetivo, proximaSessao: sessao ? descricaoSessao(sessao) : null }) + avisoEvitarParaIa(nomesEvitar(lista?.obter()))
            }}
            registarGasto={lista ? async (texto) => {
              await lista.carregar()
              const antes = lista.obter()
              const r = registarGastoNaDespensa(antes, texto, dataLocal(new Date()).slice(0, 7), () => ({ id: crypto.randomUUID(), agora: Date.now() }))
              if (!r) return null
              if (!r.alterou) return { resposta: r.resposta }
              lista.alterar(() => r.lista)
              return { resposta: r.resposta, desfazer: () => lista.alterar(() => antes) }
            } : undefined}
            adicionarCompras={lista ? async (itens) => {
              // traz primeiro a lista da conta, para não escrever por cima de alterações de outro computador
              await lista.carregar()
              const chave = dataLocal(new Date()).slice(0, 7)
              const antes = mesDe(lista.obter(), chave)
              lista.alterar((l) => importarLinhas(l, chave, itens.map((i) => ({ nome: i.nome, qty: i.qty, loja: i.loja, cat: 'auto' })), () => ({ id: crypto.randomUUID(), agora: Date.now() })).lista)
              return () => lista.alterar((l) => repor(l, chave, antes))
            } : undefined}
          />
        )}
      </main>
      {store ? <MascoteCompanheiro storage={armazemMascote} store={store} hoje={hoje} pagina={pagina} onPersonalizar={abrirMascote} carregar={carregarPainel} porComprar={numeroPorComprar} /> : null}
      {paletaAberta ? (
        <Paleta
          seccoes={[
            ...seccoesVisiveis.map((s) => ({ nome: s.nome, destino: { pagina: s.id } })),
            { nome: 'Finanças: Objetivos', destino: { pagina: 'financas', parte: 'objetivos' } },
            { nome: 'Finanças: Empréstimos', destino: { pagina: 'financas', parte: 'emprestimos' } },
            { nome: 'Finanças: Investimentos', destino: { pagina: 'financas', parte: 'investimentos' } },
            { nome: 'Finanças: Certificados de Aforro', destino: { pagina: 'financas', parte: 'certificados' } },
            { nome: 'Finanças: Gráficos e estatísticas', destino: { pagina: 'financas', parte: 'estatisticas' } },
          ]}
          recolher={recolherPaleta}
          onEscolher={irPara}
          onFechar={() => setPaletaAberta(false)}
        />
      ) : null}
    </div>
  )
}
