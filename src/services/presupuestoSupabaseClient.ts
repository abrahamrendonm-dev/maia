import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
    console.error("Faltan las variables de entorno de Supabase")
}

// Mismo proyecto de Supabase que MAIA y el blog, pero con storageKey propio:
// su sesión nunca se cruza con la de /maia ni la de /blog-editor, aunque
// compartan backend.
export const supabasePresupuesto = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { storageKey: 'guardiana-presupuesto-auth' },
})
