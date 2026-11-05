import { useEffect, useMemo, useState } from 'react'
import { LoginForm } from './auth/LoginForm'
import { CalendarioPage, type ConfigCalendario } from './calendario/CalendarioPage'
import { ComprasPage } from './compras/ComprasPage'
import { ContaPage, type ContaApi } from './conta/ContaPage'
import { criarListaStore } from './compras/lista'
import { remoteLista } from './compras/listaSupabase'
import { LembretesCard } from './lembretes/LembretesCard'
import { guardarEnviados, lembretesDevidos, lerEnviados, lerPrefs, type Prefs } from './lembretes/lembretes'
import { abrirExterno, guardarFicheiro, notificar, pedirPermissaoNotificacoes } from './lib/sistema'
import { RankingPage, type LinhaRanking } from './ranking/RankingPage'
import { supabase } from './lib/supabase'
import { criarConta, entrar, pedirRecuperacao, sair, useSession } from './auth/useSession'
import { DiaPage } from './dados/DiaPage'
import { createDayStore } from './dados/dayStore'
import { remoteSupabase } from './dados/remoteSupabase'
import { dataLocal } from './dados/resumoDia'
import { EstatisticasPage } from './estatisticas/EstatisticasPage'
import { ChatPage } from './ia/ChatPage'
import { calcularCalorias, contextoDoDia } from './ia/ia'
import { pedirIaSupabase } from './ia/iaSupabase'
import { PassadeiraPage } from './passadeira/PassadeiraPage'
import { carregarPlano } from './passadeira/planoSupabase'

type Pagina = 'dia' | 'passadeira' | 'estatisticas' | 'compras' | 'calendario' | 'chat' | 'ranking' | 'conta'

const SEPARADORES: { id: Pagina; nome: string }[] = [
  { id: 'dia', nome: 'Dia' },
  { id: 'passadeira', nome: 'Passadeira' },
  { id: 'estatisticas', nome: 'Estatísticas' },
  { id: 'compras', nome: 'Compras' },
  { id: 'calendario', nome: 'Calendário' },
  { id: 'chat', nome: 'Chat IA' },
  { id: 'ranking', nome: 'Ranking' },
  { id: 'conta', nome: 'Conta' },
]

async function pedirRanking(metrica: string, periodo: string): Promise<LinhaRanking[]> {
  const { data, error } = await supabase.rpc('ranking', { p_metrica: metrica, p_periodo: periodo })
  if (error) throw new Error(error.message)
  return ((data ?? []) as LinhaRanking[]).map((l) => ({ ...l, valor: Number(l.valor) || 0 }))
}

const VERIFICAR_LEMBRETES_MS = 30_000

function horaAgora() {
  return new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
}

function copiarTexto(texto: string): Promise<void> {
  return navigator.clipboard.writeText(texto)
}

export default function App() {
  const session = useSession()
  const [pagina, setPagina] = useState<Pagina>('dia')
  // atualiza ao abrir a secção: a app pode ficar aberta de um dia para o outro
  const [hoje, setHoje] = useState(() => dataLocal(new Date()))
  const uid = session?.user.id
  const store = useMemo(
    () => (uid ? createDayStore({ remote: remoteSupabase, storage: window.localStorage, uid }) : null),
    [uid],
  )

  const lista = useMemo(() => (uid ? criarListaStore(remoteLista(uid), window.localStorage, uid) : null), [uid])
  const configCalendario = useMemo(() => async (): Promise<ConfigCalendario> => {
    const { data, error } = await supabase.from('diario_perfil').select('config').eq('user_id', uid ?? '').maybeSingle()
    if (error) throw new Error(error.message)
    const c = (data?.config ?? {}) as { treadmillPlan?: { text?: unknown }; reminders?: ConfigCalendario['preferencias'] }
    return { plano: typeof c.treadmillPlan?.text === 'string' ? c.treadmillPlan.text : null, preferencias: c.reminders ?? null }
  }, [uid])
  const contaApi = useMemo<ContaApi>(() => ({
    async lerConfig() {
      const { data, error } = await supabase.from('diario_perfil').select('config').eq('user_id', uid ?? '').maybeSingle()
      if (error) throw new Error(error.message)
      return data?.config ?? {}
    },
    async gravarPerfil(perfil) {
      const { error } = await supabase.rpc('merge_config', { p_patch: { perfil } })
      if (error) throw new Error(error.message)
    },
    async alterarPalavraPasse(nova) {
      const { error } = await supabase.auth.updateUser({ password: nova })
      if (error) throw error
    },
    guardarFicheiro,
  }), [uid])
  const [config, setConfig] = useState<unknown>(null)
  const [podeVerRanking, setPodeVerRanking] = useState(false)
  const prefs: Prefs = useMemo(() => lerPrefs(config), [config])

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
      if (!devidos.length) return
      devidos.forEach((l) => notificar(l.titulo, l.corpo))
      guardarEnviados(window.localStorage, uid, dia, [...enviados, ...devidos.map((l) => l.id)])
    }
    verificar()
    const t = setInterval(verificar, VERIFICAR_LEMBRETES_MS)
    return () => clearInterval(t)
  }, [uid, store, prefs, config])

  const plano = useMemo(() => () => (uid ? carregarPlano(uid, window.localStorage) : Promise.resolve(null)), [uid])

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
      <header className="topo">
        <div className="topo-esquerda">
          <h1 className="marca">Diário de Vida</h1>
          <nav className="navegacao" aria-label="Secções">
            {SEPARADORES.filter((s) => s.id !== 'ranking' || podeVerRanking).map((s) => (
              <button
                type="button"
                key={s.id}
                className="separador"
                aria-current={pagina === s.id ? 'page' : undefined}
                onClick={() => {
                  setHoje(dataLocal(new Date()))
                  setPagina(s.id)
                }}
              >{s.nome}</button>
            ))}
          </nav>
        </div>
        <div className="conta">
          <span title={session.user.email}>{session.user.email}</span>
          <button type="button" className="secundario" onClick={() => void sair()}>Sair</button>
        </div>
      </header>
      <main className="conteudo">
        {pagina === 'dia' ? (
          <DiaPage store={store} calcularKcal={(nome) => calcularCalorias(nome, pedirIaSupabase, window.localStorage)} />
        ) : pagina === 'passadeira' ? (
          <PassadeiraPage store={store} hoje={hoje} carregarPlano={plano} />
        ) : pagina === 'estatisticas' ? (
          <EstatisticasPage store={store} hoje={hoje} />
        ) : pagina === 'compras' && lista ? (
          <ComprasPage store={lista} hoje={hoje} copiar={copiarTexto} />
        ) : pagina === 'conta' ? (
          <ContaPage
            store={store}
            hoje={hoje}
            email={session.user.email ?? ''}
            horaAgora={horaAgora}
            api={contaApi}
            extra={(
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
            )}
          />
        ) : pagina === 'ranking' ? (
          <RankingPage pedir={pedirRanking} />
        ) : pagina === 'calendario' ? (
          <CalendarioPage hoje={hoje} carregar={configCalendario} abrirExterno={abrirExterno} guardarFicheiro={guardarFicheiro} />
        ) : (
          <ChatPage
            uid={session.user.id}
            storage={window.localStorage}
            pedir={pedirIaSupabase}
            contexto={() => contextoDoDia(store.getDay(dataLocal(new Date())))}
          />
        )}
      </main>
    </div>
  )
}
