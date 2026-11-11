import { createClient } from '@supabase/supabase-js'
import { invoke } from '@tauri-apps/api/core'
import { criarArmazemSessao } from '../auth/armazemSessao'

// Chave publicável: pode estar no cliente. O acesso aos dados é limitado pelo RLS.
const SUPABASE_URL = 'https://nocafjkyiaigxttwdkei.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JemTyDpY6iPhrpSAemaQDg_ws94_aBm'

// Na app, a sessão fica no cofre do Windows; no browser (desenvolvimento), no localStorage.
const naApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
const storage = naApp
  ? criarArmazemSessao({
      ler: (chave) => invoke<string | null>('sessao_ler', { chave }),
      guardar: (chave, valor) => invoke<void>('sessao_guardar', { chave, valor }),
      apagar: (chave) => invoke<void>('sessao_apagar', { chave }),
    }, window.localStorage)
  : undefined

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { storage } })
