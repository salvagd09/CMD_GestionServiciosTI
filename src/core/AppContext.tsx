// Contexto de aplicación: sesión (autenticación), empresa (tenant), datos y auditoría transversal.
// Dos modos de persistencia con la misma interfaz para las pantallas:
//  - demo: datos en localStorage (sin backend)
//  - supabase: PostgreSQL + Auth en Supabase (se activa con las variables VITE_SUPABASE_*)
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { crearBaseDemo, DB_VERSION } from '../data/seed'
import { accionesRemotas, cargarDesdeSupabase, cerrarSesion, iniciarSesion, usuarioSesion } from '../data/remoto'
import { accionesLocales, type Acciones, type Aplicar } from '../services/acciones'
import { ReglaNegocioError } from '../services/common'
import { uid } from './format'
import { puede, type Permiso } from './permissions'
import { MODO_SUPABASE, supabase } from './supabase'
import type { Database, Usuario } from './types'

const DB_KEY = 'gestor-ventas.db'
const SESSION_KEY = 'gestor-ventas.sesion'

function cargarDbLocal(): Database {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      const db = JSON.parse(raw) as Database
      if (db.version === DB_VERSION) return db
    }
  } catch { /* datos corruptos: se regeneran */ }
  return crearBaseDemo()
}

const baseVacia = (): Database => ({
  version: DB_VERSION,
  empresa: { id: '', codigo: '', razonSocial: '', nombreComercial: '', ruc: '', direccion: '', telefono: '', plan: 'BASICO' },
  usuarios: [], clientes: [], productos: [], movimientos: [], proformas: [], cotizaciones: [], ventas: [], auditoria: [], invitaciones: [],
  seq: { venta: 0, proforma: 0, cotizacion: 0, producto: 0 },
})

export interface Toast {
  id: string
  tipo: 'ok' | 'error' | 'info'
  texto: string
}

interface AppState {
  modo: 'demo' | 'supabase'
  db: Database
  user: Usuario | null
  /** true mientras se recupera la sesión y se descargan los datos */
  cargando: boolean
  /** true cuando se abrió el enlace de recuperación de contraseña (modo Supabase) */
  recuperacion: boolean
  terminarRecuperacion: () => void
  puede: (p: Permiso) => boolean
  login: (codigoEmpresa: string, email: string, password: string) => Promise<string | null>
  logout: () => void
  /**
   * Ejecuta una acción de negocio (local o en Supabase); muestra el mensaje de éxito o el error.
   * Devuelve el resultado (o `true` si no tiene) o `undefined` si falló.
   */
  ejecutar: <T>(fn: (a: Acciones) => Promise<T>, okMsg?: string) => Promise<T | true | undefined>
  /** Vuelve a descargar los datos del servidor (solo modo Supabase). */
  recargar: () => Promise<void>
  toasts: Toast[]
  notify: (texto: string, tipo?: Toast['tipo']) => void
  restaurarDemo: () => void
  importar: (db: Database) => void
}

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Database>(() => (MODO_SUPABASE ? baseVacia() : cargarDbLocal()))
  const [userId, setUserId] = useState<string | null>(() => (MODO_SUPABASE ? null : sessionStorage.getItem(SESSION_KEY)))
  const [cargando, setCargando] = useState(MODO_SUPABASE)
  const [recuperacion, setRecuperacion] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const dbRef = useRef(db)
  const ocupado = useRef(false)

  useEffect(() => {
    dbRef.current = db
    if (!MODO_SUPABASE) localStorage.setItem(DB_KEY, JSON.stringify(db))
  }, [db])

  const user = useMemo(() => db.usuarios.find((u) => u.id === userId && u.activo) ?? null, [db, userId])
  const userRef = useRef(user)
  useEffect(() => { userRef.current = user }, [user])

  const notify = useCallback((texto: string, tipo: Toast['tipo'] = 'ok') => {
    const id = uid()
    setToasts((t) => [...t, { id, tipo, texto }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tipo === 'error' ? 6000 : 3500)
  }, [])

  const recargar = useCallback(async () => {
    if (!MODO_SUPABASE) return
    const nueva = await cargarDesdeSupabase()
    dbRef.current = nueva
    setDb(nueva)
  }, [])

  // Modo Supabase: recuperar la sesión guardada y escuchar cierres de sesión
  useEffect(() => {
    if (!supabase) return
    let vivo = true
    usuarioSesion()
      .then(async (id) => {
        if (id) { await recargar(); if (vivo) setUserId(id) }
      })
      .catch((e) => { console.error(e); notify(e instanceof ReglaNegocioError ? e.message : 'No se pudo conectar con el servidor.', 'error') })
      .finally(() => { if (vivo) setCargando(false) })
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_OUT') { setUserId(null); setDb(baseVacia()) }
      if (evento === 'PASSWORD_RECOVERY') setRecuperacion(true)
    })
    // Al volver a la pestaña se actualizan los datos (otros usuarios pueden haber registrado ventas)
    const alVolver = () => { if (document.visibilityState === 'visible' && userRef.current) recargar().catch(console.error) }
    document.addEventListener('visibilitychange', alVolver)
    return () => { vivo = false; data.subscription.unsubscribe(); document.removeEventListener('visibilitychange', alVolver) }
  }, [recargar, notify])

  // Acciones: en modo demo se aplican los servicios puros sobre la base local.
  // Se crean al ejecutar (nunca durante el render) para leer siempre los datos más recientes.
  const crearAcciones = useCallback((): Acciones => {
    if (MODO_SUPABASE) {
      return accionesRemotas(() => ({ db: dbRef.current, ctx: { user: userRef.current! } }), recargar)
    }
    const aplicar: Aplicar = (fn) => {
      const u = userRef.current!
      const r = fn(dbRef.current, { user: u })
      const entrada = { id: uid(), fecha: new Date().toISOString(), usuarioId: u.id, ...r.log }
      const nueva = { ...r.db, auditoria: [entrada, ...r.db.auditoria].slice(0, 2000) }
      dbRef.current = nueva
      setDb(nueva)
      return r.data as never
    }
    return accionesLocales(aplicar)
  }, [recargar])

  const ejecutar = useCallback(
    async <T,>(fn: (a: Acciones) => Promise<T>, okMsg?: string): Promise<T | true | undefined> => {
      if (!userRef.current || ocupado.current) return undefined
      ocupado.current = true
      try {
        const r = await fn(crearAcciones())
        if (okMsg) notify(okMsg)
        return r ?? true
      } catch (e) {
        notify(e instanceof ReglaNegocioError ? e.message : 'Ocurrió un error inesperado.', 'error')
        if (!(e instanceof ReglaNegocioError)) console.error(e)
        return undefined
      } finally {
        ocupado.current = false
      }
    },
    [crearAcciones, notify],
  )

  const login = useCallback(
    async (codigoEmpresa: string, email: string, password: string): Promise<string | null> => {
      if (MODO_SUPABASE) {
        const err = await iniciarSesion(codigoEmpresa, email, password)
        if (err) return err
        try {
          await recargar()
        } catch (e) {
          await cerrarSesion()
          return e instanceof ReglaNegocioError ? e.message : 'No se pudieron cargar los datos de tu empresa.'
        }
        localStorage.setItem('gestor-ventas.codigo', codigoEmpresa.trim().toLowerCase())
        setUserId(await usuarioSesion())
        return null
      }
      const d = dbRef.current
      if (codigoEmpresa.trim().toLowerCase() !== d.empresa.codigo) return 'Código de empresa no encontrado.'
      const u = d.usuarios.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
      if (!u || u.password !== password) return 'Correo o contraseña incorrectos.'
      if (!u.activo) return 'Tu usuario está desactivado. Consulta con el administrador.'
      sessionStorage.setItem(SESSION_KEY, u.id)
      setUserId(u.id)
      setDb((x) => ({ ...x, auditoria: [{ id: uid(), fecha: new Date().toISOString(), usuarioId: u.id, accion: 'Inicio de sesión', modulo: 'Autenticación', detalle: u.email }, ...x.auditoria] }))
      return null
    },
    [recargar],
  )

  const logout = useCallback(() => {
    if (MODO_SUPABASE) cerrarSesion().catch(console.error)
    else sessionStorage.removeItem(SESSION_KEY)
    setUserId(null)
    location.hash = '#/'
  }, [])

  const value: AppState = {
    modo: MODO_SUPABASE ? 'supabase' : 'demo',
    db,
    user,
    cargando,
    recuperacion,
    terminarRecuperacion: () => setRecuperacion(false),
    puede: (p) => (user ? puede(user.rol, p) : false),
    login,
    logout,
    ejecutar,
    recargar,
    toasts,
    notify,
    restaurarDemo: () => { if (!MODO_SUPABASE) { setDb(crearBaseDemo()); notify('Se restauraron los datos de demostración.', 'info') } },
    importar: (nueva) => { if (!MODO_SUPABASE) { setDb(nueva); notify('Respaldo restaurado correctamente.', 'info') } },
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const c = useContext(AppContext)
  if (!c) throw new Error('useApp debe usarse dentro de AppProvider')
  return c
}

// Ayudantes de consulta
// eslint-disable-next-line react-refresh/only-export-components
export const nombreDe = (db: Database) => ({
  cliente: (id: string) => db.clientes.find((c) => c.id === id)?.nombre ?? '—',
  // Las acciones de las tareas programadas del backend no tienen usuario
  usuario: (id?: string) => (id === '' ? 'Sistema' : db.usuarios.find((u) => u.id === id)?.nombre ?? '—'),
  producto: (id: string) => db.productos.find((p) => p.id === id)?.nombre ?? '—',
})
