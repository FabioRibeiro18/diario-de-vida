import { useMemo } from 'react'
import { LoginForm } from './auth/LoginForm'
import { entrar, sair, useSession } from './auth/useSession'
import { DiaPage } from './dados/DiaPage'
import { createDayStore } from './dados/dayStore'
import { remoteSupabase } from './dados/remoteSupabase'

export default function App() {
  const session = useSession()
  const uid = session?.user.id
  const store = useMemo(
    () => (uid ? createDayStore({ remote: remoteSupabase, storage: window.localStorage, uid }) : null),
    [uid],
  )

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
        <h1 className="marca">Diário de Vida</h1>
        <div className="conta">
          <span title={session.user.email}>{session.user.email}</span>
          <button type="button" className="secundario" onClick={() => void sair()}>Sair</button>
        </div>
      </header>
      <main className="conteudo">
        <DiaPage store={store} />
      </main>
    </div>
  )
}
