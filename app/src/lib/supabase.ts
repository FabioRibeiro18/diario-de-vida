import { createClient } from '@supabase/supabase-js'

// Chave publicável: pode estar no cliente. O acesso aos dados é limitado pelo RLS.
const SUPABASE_URL = 'https://nocafjkyiaigxttwdkei.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JemTyDpY6iPhrpSAemaQDg_ws94_aBm'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
