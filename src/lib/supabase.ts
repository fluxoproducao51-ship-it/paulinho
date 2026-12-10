import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://eszjpssmmzhjqkfwiyif.supabase.co'
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Modo demonstração (VITE_DEMO=1): roda só no navegador com os dados iniciais, sem Supabase. */
export const modoDemo = import.meta.env.VITE_DEMO === '1'

export const supabaseConfigurado = Boolean(key) || modoDemo

export const supabase: SupabaseClient = createClient(url, key || 'chave-ausente', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
