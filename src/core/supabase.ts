// Conexión con el backend en Supabase (PostgreSQL + Auth).
// Si no hay variables de entorno, la app funciona en modo demostración con datos locales.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
export const MODO_SUPABASE = supabase !== null
