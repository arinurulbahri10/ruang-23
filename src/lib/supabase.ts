import { createClient } from '@supabase/supabase-js'

// Publishable keys are intended for browser use. RLS and database grants remain
// the security boundary. Never replace this with a secret/service_role key.
const defaultProjectUrl = 'https://aihbfgzhzpztdifeygnb.supabase.co'
const defaultPublishableKey = 'sb_publishable_o1h2iKPIpUe8XDytjAAEyw_67e5taye'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || defaultProjectUrl
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || defaultPublishableKey

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null
