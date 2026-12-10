import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// A chave "publishable" é feita para ficar no navegador: quem protege os dados é a
// segurança (RLS) do banco, que só deixa e-mails liberados lerem e gravarem.
// Variáveis de ambiente (VITE_ ou NEXT_PUBLIC_) têm prioridade sobre estes padrões.
const URL_PADRAO = 'https://eszjpssmmzhjqkfwiyif.supabase.co'
const CHAVE_PADRAO = 'sb_publishable_yrc7EncnyOm0_ybeXD1tIw_twDRp4UW'

const env = import.meta.env
const url: string = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || URL_PADRAO
const key: string =
  env.VITE_SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  CHAVE_PADRAO

/** Modo demonstração (VITE_DEMO=1): roda só no navegador com os dados iniciais, sem Supabase. */
export const modoDemo = env.VITE_DEMO === '1'

export const supabaseConfigurado = Boolean(key) || modoDemo

export const supabase: SupabaseClient = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
