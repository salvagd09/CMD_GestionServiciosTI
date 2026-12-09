/* eslint-disable react-refresh/only-export-components -- NAV y utilidades junto al layout; solo afecta al HMR */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../core/AppContext'
import { PLANES, ROLES } from '../core/format'
import type { Permiso } from '../core/permissions'
import { Link, useRoute } from '../core/router'
import { Icon, type IconName } from './Icon'
import { Notificaciones } from './Notificaciones'

export function Logo({ alto = 62 }: { alto?: number }) {
  const s = alto / 62
  return (
    <span style={{ display: 'inline-flex', gap: 6 * s }} aria-label="Consorcio Metálicos Díaz">
      <span style={{ width: 56 * s, height: 62 * s, background: 'var(--logo-rojo)', color: '#fff', display: 'grid', placeItems: 'center', fontFamily: 'Impact, "Arial Black", sans-serif', fontSize: 46 * s, lineHeight: 1 }}>C</span>
      <span style={{ width: 56 * s, height: 62 * s, background: '#fff', border: '1px solid #cfd8de', color: 'var(--logo-azul)', display: 'grid', placeItems: 'center', fontFamily: 'Impact, "Arial Black", sans-serif', fontSize: 46 * s, lineHeight: 1 }}>D</span>
    </span>
  )
}

interface ItemNav { to: string; etiqueta: string; permiso: Permiso; icono: IconName }

export const NAV: ItemNav[] = [
  { to: '/', etiqueta: 'Inicio', permiso: 'dashboard.ver', icono: 'home' },
  { to: '/ventas', etiqueta: 'Ventas', permiso: 'clientes.ver', icono: 'cart' },
  { to: '/pagos', etiqueta: 'Pagos y saldos', permiso: 'clientes.ver', icono: 'wallet' },
  { to: '/clientes', etiqueta: 'Clientes', permiso: 'clientes.ver', icono: 'users' },
  { to: '/catalogo', etiqueta: 'Productos', permiso: 'catalogo.ver', icono: 'box' },
  { to: '/inventario', etiqueta: 'Inventario', permiso: 'inventario.gestionar', icono: 'layers' },
  { to: '/proformas', etiqueta: 'Proformas', permiso: 'clientes.ver', icono: 'file' },
  { to: '/cotizaciones', etiqueta: 'Cotizaciones', permiso: 'clientes.ver', icono: 'ruler' },
  { to: '/reportes', etiqueta: 'Reportes', permiso: 'reportes.ver', icono: 'chart' },
  { to: '/usuarios', etiqueta: 'Usuarios', permiso: 'usuarios.gestionar', icono: 'shield' },
]

export function Layout({ children }: { children: ReactNode }) {
  const { db, user, puede, logout } = useApp()
  const { path } = useRoute()
  const [menuCuenta, setMenuCuenta] = useState(false)
  const [menuMovil, setMenuMovil] = useState(false)
  const cuentaRef = useRef<HTMLDivElement>(null)
  const [rutaPrevia, setRutaPrevia] = useState(path)
  if (rutaPrevia !== path) { setRutaPrevia(path); setMenuCuenta(false); setMenuMovil(false) }
  useEffect(() => {
    const f = (e: MouseEvent) => { if (cuentaRef.current && !cuentaRef.current.contains(e.target as Node)) setMenuCuenta(false) }
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [])
  if (!user) return null
  const activo = (to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(to + '/'))
  const pendientesWeb = db.ventas.filter((v) => v.estado === 'PENDIENTE').length

  return (
    <>
      <header className="barra-app">
        <div className="contenedor">
          <Link to="/" className="barra-marca" aria-label="Inicio">
            <span className="barra-logo"><Logo alto={40} /></span>
            <span className="barra-titulo">
              <b>Gestor de ventas</b>
              <small>{db.empresa.nombreComercial}</small>
            </span>
          </Link>
          <nav className={`nav-links ${menuMovil ? 'abierto' : ''}`} aria-label="Módulos">
            {NAV.filter((n) => puede(n.permiso)).map((n) => (
              <Link key={n.to} to={n.to} className={activo(n.to) ? 'activo' : ''} aria-current={activo(n.to) ? 'page' : undefined}>
                {n.etiqueta}
                {n.to === '/pagos' && pendientesWeb > 0 && <span className="nav-contador" aria-label={`${pendientesWeb} pendientes`}>{pendientesWeb}</span>}
              </Link>
            ))}
          </nav>
          <Notificaciones key={user.id} />
          <div className="mi-cuenta" ref={cuentaRef}>
            <button onClick={() => setMenuCuenta((v) => !v)} aria-expanded={menuCuenta}>
              <Icon name="user" size={15} /> <span className="mi-cuenta-nombre">{user.nombre}</span> <Icon name="chevron" size={14} />
            </button>
            {menuCuenta && (
              <div className="menu-cuenta">
                <div className="quien"><b>{user.nombre}</b><small>{user.email} · {ROLES[user.rol]}</small><small>{db.empresa.razonSocial} · Plan {PLANES[db.empresa.plan]}</small></div>
                {puede('auditoria.ver') && <Link to="/auditoria"><Icon name="clock" size={16} /> Auditoría</Link>}
                {puede('empresa.configurar') && <Link to="/configuracion"><Icon name="settings" size={16} /> Empresa y suscripción</Link>}
                <button onClick={logout}><Icon name="logout" size={16} /> Cerrar sesión</button>
              </div>
            )}
          </div>
          <button className="btn-menu-movil" onClick={() => setMenuMovil((v) => !v)} aria-label="Abrir menú" aria-expanded={menuMovil}><Icon name="menu" /></button>
        </div>
      </header>

      <main className="contenedor">{children}</main>

      <footer className="pie">
        <div className="contenedor">
          <span>Sistema gestor de ventas · SaaS para MYPE del sector mobiliario</span>
          <span>La emisión de boletas y facturas continúa en SUNAT.</span>
        </div>
      </footer>

      <div className="soporte-flotante no-print">
        <span className="burbuja">¿Necesitas ayuda con el sistema?</span>
        <button aria-label="Soporte técnico" title="Soporte del proveedor TI: soporte@gestorventas.pe" onClick={() => alert('Soporte del proveedor TI\nCorreo: soporte@gestorventas.pe\nHorario: lunes a sábado, 9:00 a 18:00')}>
          <Icon name="headset" size={28} />
        </button>
      </div>
    </>
  )
}

export function Migas({ items }: { items: { etiqueta: string; to?: string }[] }) {
  return (
    <nav className="migas" aria-label="Ruta">
      <Link to="/" aria-label="Inicio"><Icon name="home" size={15} /></Link>
      {items.map((i) => (
        <span key={i.etiqueta} className="fila" style={{ gap: 10 }}>
          <span className="div">/</span>
          {i.to ? <Link to={i.to}>{i.etiqueta}</Link> : <span>{i.etiqueta}</span>}
        </span>
      ))}
    </nav>
  )
}

export function Toasts() {
  const { toasts } = useApp()
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tipo}`}>
          <Icon name={t.tipo === 'error' ? 'alert' : t.tipo === 'info' ? 'info' : 'check'} />
          <span>{t.texto}</span>
        </div>
      ))}
    </div>
  )
}
