import { Fragment, type ReactNode } from 'react'
import { Layout, Toasts } from './components/Layout'
import { Vacio } from './components/ui'
import { AppProvider, useApp } from './core/AppContext'
import type { Permiso } from './core/permissions'
import { match, useRoute } from './core/router'
import Auditoria from './modules/auditoria/Auditoria'
import Login from './modules/auth/Login'
import ClienteDetalle from './modules/clientes/ClienteDetalle'
import Clientes from './modules/clientes/Clientes'
import Configuracion from './modules/configuracion/Configuracion'
import CotizacionDetalle from './modules/cotizaciones/CotizacionDetalle'
import CotizacionForm from './modules/cotizaciones/CotizacionForm'
import Cotizaciones from './modules/cotizaciones/Cotizaciones'
import Dashboard from './modules/dashboard/Dashboard'
import Pagos from './modules/pagos/Pagos'
import Catalogo from './modules/productos/Catalogo'
import Inventario from './modules/productos/Inventario'
import ProformaDetalle from './modules/proformas/ProformaDetalle'
import ProformaForm from './modules/proformas/ProformaForm'
import Proformas from './modules/proformas/Proformas'
import Reportes from './modules/reportes/Reportes'
import Usuarios from './modules/usuarios/Usuarios'
import VentaDetalle from './modules/ventas/VentaDetalle'
import VentaForm from './modules/ventas/VentaForm'
import Ventas from './modules/ventas/Ventas'

type Ruta = { patron: string; permiso: Permiso; render: (p: Record<string, string>) => ReactNode }

// Rutas de la capa de presentación, protegidas por permiso (autorización por rol)
const RUTAS: Ruta[] = [
  { patron: '/', permiso: 'dashboard.ver', render: () => <Dashboard /> },
  { patron: '/ventas', permiso: 'clientes.ver', render: () => <Ventas /> },
  { patron: '/ventas/nueva', permiso: 'ventas.registrar', render: () => <VentaForm /> },
  { patron: '/ventas/:id', permiso: 'clientes.ver', render: (p) => <VentaDetalle id={p.id} /> },
  { patron: '/pagos', permiso: 'clientes.ver', render: () => <Pagos /> },
  { patron: '/clientes', permiso: 'clientes.ver', render: () => <Clientes /> },
  { patron: '/clientes/:id', permiso: 'clientes.ver', render: (p) => <ClienteDetalle id={p.id} /> },
  { patron: '/catalogo', permiso: 'catalogo.ver', render: () => <Catalogo /> },
  { patron: '/inventario', permiso: 'inventario.gestionar', render: () => <Inventario /> },
  { patron: '/proformas', permiso: 'clientes.ver', render: () => <Proformas /> },
  { patron: '/proformas/nueva', permiso: 'proformas.generar', render: () => <ProformaForm /> },
  { patron: '/proformas/:id', permiso: 'clientes.ver', render: (p) => <ProformaDetalle id={p.id} /> },
  { patron: '/cotizaciones', permiso: 'clientes.ver', render: () => <Cotizaciones /> },
  { patron: '/cotizaciones/nueva', permiso: 'cotizaciones.generar', render: () => <CotizacionForm /> },
  { patron: '/cotizaciones/:id/editar', permiso: 'cotizaciones.generar', render: (p) => <CotizacionForm id={p.id} /> },
  { patron: '/cotizaciones/:id', permiso: 'clientes.ver', render: (p) => <CotizacionDetalle id={p.id} /> },
  { patron: '/reportes', permiso: 'reportes.ver', render: () => <Reportes /> },
  { patron: '/usuarios', permiso: 'usuarios.gestionar', render: () => <Usuarios /> },
  { patron: '/auditoria', permiso: 'auditoria.ver', render: () => <Auditoria /> },
  { patron: '/configuracion', permiso: 'empresa.configurar', render: () => <Configuracion /> },
]

function Enrutador() {
  const { user, puede, cargando, recuperacion } = useApp()
  const { path } = useRoute()
  if (cargando) return <div className="pantalla-carga" role="status"><span className="spinner" /> Cargando datos de la empresa…</div>
  if (!user || recuperacion) return <Login />
  let contenido: ReactNode = <Vacio icono="search" texto="La página solicitada no existe." />
  for (const r of RUTAS) {
    const p = match(r.patron, path)
    if (p) {
      contenido = puede(r.permiso)
        ? r.render(p)
        : <Vacio icono="lock" texto="Tu rol no tiene acceso a este módulo." />
      break
    }
  }
  // La clave reinicia el estado de la página al cambiar de ruta
  return <Layout><Fragment key={path}>{contenido}</Fragment></Layout>
}

export default function App() {
  return (
    <AppProvider>
      <Enrutador />
      <Toasts />
    </AppProvider>
  )
}
