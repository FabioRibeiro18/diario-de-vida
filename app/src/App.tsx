import { useMemo, useState } from 'react'
import { LoginForm } from './auth/LoginForm'
import { CalendarioPage, type ConfigCalendario } from './calendario/CalendarioPage'
import { ComprasPage } from './compras/ComprasPage'
import { ContaPage, type ContaApi } from './conta/ContaPage'
import { criarListaStore } from './compras/lista'
import { remoteLista } from './compras/listaSupabase'
import { abrirExterno, guardarFicheiro } from './lib/sistema'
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

type Pagina = 'dia' | 'passadeira' | 'estatisticas' | 'compras' | 'calendario' | 'chat' | 'conta'

const SEPARADORES: { id: Pagina; nome: string }[] = [
  { id: 'dia', nome: 'Dia' },
  { id: 'passadeira', nome: 'Passadeira' },
  { id: 'estatisticas', nome: 'Estatísticas' },
  { id: 'compras', nome: 'Compras' },
  { id: 'calendario', nome: 'Calendário' },
  { id: 'chat', nome: 'Chat IA' },
  { id: 'conta', nome: 'Conta' },
]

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
            {SEPARADORES.map((s) => (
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
          <ContaPage store={store} hoje={hoje} email={session.user.email ?? ''} horaAgora={horaAgora} api={contaApi} />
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
