import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
    console.error("Faltan las variables de entorno de Supabase")
}

// Mismo proyecto de Supabase que MAIA (services/supabaseClient.ts), pero con
// su propia sesión de autenticación (storageKey distinto). Así, iniciar
// sesión en /maia no da acceso automático a /blog-editor, ni viceversa: cada
// uno requiere su propio login, aunque ambos puedan usar la misma cuenta.
export const supabaseBlogEditor = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { storageKey: 'guardiana-blog-editor-auth' },
})
