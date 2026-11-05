import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// O link de recuperação abre na app publicada, onde se define a palavra-passe nova.
const URL_RECUPERACAO = 'https://fabioribeiro18.github.io/diario-de-vida/'

// undefined: ainda a verificar; null: sem sessão
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSession(nova))
    return () => data.subscription.unsubscribe()
  }, [])

  return session
}

export async function entrar(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function criarConta(email: string, password: string): Promise<void> {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) throw error
  if (!data.session) await entrar(email, password)
}

export async function pedirRecuperacao(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: URL_RECUPERACAO })
  if (error) throw error
}

export async function sair(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}
