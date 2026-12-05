// Contexto de aplicación: sesión (autenticación), empresa (tenant), datos y auditoría transversal.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { crearBaseDemo, DB_VERSION } from '../data/seed'
import { ReglaNegocioError, type Ctx, type Resultado } from '../services/common'
import { uid } from './format'
import { puede, type Permiso } from './permissions'
import type { Database, Usuario } from './types'

const DB_KEY = 'gestor-ventas.db'
const SESSION_KEY = 'gestor-ventas.sesion'

function cargarDb(): Database {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      const db = JSON.parse(raw) as Database
      if (db.version === DB_VERSION) return db
    }
  } catch { /* datos corruptos: se regeneran */ }
  return crearBaseDemo()
}

export interface Toast {
  id: string
  tipo: 'ok' | 'error' | 'info'
  texto: string
}

interface AppState {
  db: Database
  user: Usuario | null
  puede: (p: Permiso) => boolean
  login: (codigoEmpresa: string, email: string, password: string) => string | null
  logout: () => void
  /** Ejecuta un servicio de negocio; registra auditoría y notifica. Devuelve `data` o undefined si falló. */
  run: <T>(fn: (db: Database, ctx: Ctx) => Resultado<T>, okMsg?: string) => T | true | undefined
  toasts: Toast[]
  notify: (texto: string, tipo?: Toast['tipo']) => void
  restaurarDemo: () => void
  importar: (db: Database) => void
}

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Database>(cargarDb)
  const [userId, setUserId] = useState<string | null>(() => sessionStorage.getItem(SESSION_KEY))
  const [toasts, setToasts] = useState<Toast[]>([])

  useEffect(() => {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  }, [db])

  const user = useMemo(() => db.usuarios.find((u) => u.id === userId && u.activo) ?? null, [db, userId])

  const notify = useCallback((texto: string, tipo: Toast['tipo'] = 'ok') => {
    const id = uid()
    setToasts((t) => [...t, { id, tipo, texto }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tipo === 'error' ? 6000 : 3500)
  }, [])

  const run = useCallback(
    <T,>(fn: (db: Database, ctx: Ctx) => Resultado<T>, okMsg?: string): T | true | undefined => {
      if (!user) return undefined
      try {
        const r = fn(db, { user })
        const entrada = { id: uid(), fecha: new Date().toISOString(), usuarioId: user.id, ...r.log }
        setDb({ ...r.db, auditoria: [entrada, ...r.db.auditoria].slice(0, 2000) })
        if (okMsg) notify(okMsg)
        return r.data ?? true
      } catch (e) {
        notify(e instanceof ReglaNegocioError ? e.message : 'Ocurrió un error inesperado.', 'error')
        if (!(e instanceof ReglaNegocioError)) console.error(e)
        return undefined
      }
    },
    [db, user, notify],
  )

  const login = useCallback(
    (codigoEmpresa: string, email: string, password: string) => {
      if (codigoEmpresa.trim().toLowerCase() !== db.empresa.codigo) return 'Código de empresa no encontrado.'
      const u = db.usuarios.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
      if (!u || u.password !== password) return 'Correo o contraseña incorrectos.'
      if (!u.activo) return 'Tu usuario está desactivado. Consulta con el administrador.'
      sessionStorage.setItem(SESSION_KEY, u.id)
      setUserId(u.id)
      setDb((d) => ({ ...d, auditoria: [{ id: uid(), fecha: new Date().toISOString(), usuarioId: u.id, accion: 'Inicio de sesión', modulo: 'Autenticación', detalle: u.email }, ...d.auditoria] }))
      return null
    },
    [db],
  )

  const logout = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEY)
    setUserId(null)
    location.hash = '#/'
  }, [])

  const value: AppState = {
    db,
    user,
    puede: (p) => (user ? puede(user.rol, p) : false),
    login,
    logout,
    run,
    toasts,
    notify,
    restaurarDemo: () => { setDb(crearBaseDemo()); notify('Se restauraron los datos de demostración.', 'info') },
    importar: (nueva) => { setDb(nueva); notify('Respaldo restaurado correctamente.', 'info') },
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
  usuario: (id?: string) => db.usuarios.find((u) => u.id === id)?.nombre ?? '—',
  producto: (id: string) => db.productos.find((p) => p.id === id)?.nombre ?? '—',
})
