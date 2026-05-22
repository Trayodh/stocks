import { createClient } from '@supabase/supabase-js'

const url  = import.meta.env.VITE_SUPABASE_URL
const key  = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || url.includes('your-project-id')) {
  console.warn('[Supabase] Missing credentials — set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local')
}

export const supabase = createClient(url ?? 'https://placeholder.supabase.co', key ?? 'placeholder')

export const isConfigured = () =>
  !!(url && key && !url.includes('your-project-id') && !key.includes('your-anon'))
