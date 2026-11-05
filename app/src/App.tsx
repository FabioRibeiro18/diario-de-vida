import { useMemo, useState } from 'react'
import { LoginForm } from './auth/LoginForm'
import { entrar, sair, useSession } from './auth/useSession'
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

export default function App() {
  const session = useSession()
  const [pagina, setPagina] = useState<'dia' | 'passadeira' | 'estatisticas' | 'chat'>('dia')
  // atualiza ao abrir a secção: a app pode ficar aberta de um dia para o outro
  const [hoje, setHoje] = useState(() => dataLocal(new Date()))
  const uid = session?.user.id
  const store = useMemo(
    () => (uid ? createDayStore({ remote: remoteSupabase, storage: window.localStorage, uid }) : null),
    [uid],
  )

  const plano = useMemo(() => () => (uid ? carregarPlano(uid, window.localStorage) : Promise.resolve(null)), [uid])

  if (session === undefined) return <main className="centro" aria-busy="true" />
  if (!session || !store) {
    return (
      <main className="centro">
        <LoginForm onEntrar={entrar} />
      </main>
    )
  }

  return (
    <div className="shell">
      <header className="topo">
        <div className="topo-esquerda">
          <h1 className="marca">Diário de Vida</h1>
          <nav className="navegacao" aria-label="Secções">
            <button type="button" className="separador" aria-current={pagina === 'dia' ? 'page' : undefined} onClick={() => setPagina('dia')}>Dia</button>
            <button type="button" className="separador" aria-current={pagina === 'passadeira' ? 'page' : undefined} onClick={() => {
              setHoje(dataLocal(new Date()))
              setPagina('passadeira')
            }}>Passadeira</button>
            <button
              type="button"
              className="separador"
              aria-current={pagina === 'estatisticas' ? 'page' : undefined}
              onClick={() => {
                setHoje(dataLocal(new Date()))
                setPagina('estatisticas')
              }}
            >Estatísticas</button>
            <button type="button" className="separador" aria-current={pagina === 'chat' ? 'page' : undefined} onClick={() => setPagina('chat')}>Chat IA</button>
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
