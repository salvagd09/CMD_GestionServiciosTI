// Autorización por rol y límites del plan contratado (contexto de empresa SaaS)
import type { PlanId, Rol } from './types'

export type Permiso =
  | 'dashboard.ver'
  | 'clientes.ver'
  | 'clientes.editar'
  | 'catalogo.ver'
  | 'productos.gestionar'
  | 'inventario.gestionar'
  | 'inventario.reponer'
  | 'ventas.registrar'
  | 'ventas.supervisar'
  | 'pagos.validar'
  | 'proformas.generar'
  | 'cotizaciones.generar'
  | 'reportes.ver'
  | 'usuarios.gestionar'
  | 'auditoria.ver'
  | 'empresa.configurar'

// inventario.reponer: registrar la llegada de stock nuevo (entrada); salidas y ajustes son del administrador
const comunes: Permiso[] = ['dashboard.ver', 'clientes.ver', 'catalogo.ver', 'inventario.reponer']

export const PERMISOS_POR_ROL: Record<Rol, Permiso[]> = {
  VENDEDOR: [
    ...comunes,
    'clientes.editar',
    'ventas.registrar',
    'pagos.validar',
    'proformas.generar',
    'cotizaciones.generar',
  ],
  ADMIN: [
    ...comunes,
    'productos.gestionar',
    'inventario.gestionar',
    'ventas.supervisar',
    'reportes.ver',
    'usuarios.gestionar',
    'auditoria.ver',
    'empresa.configurar',
  ],
}

export const puede = (rol: Rol, p: Permiso) => PERMISOS_POR_ROL[rol].includes(p)

export interface LimitesPlan {
  usuarios: number
  establecimientos: number
  reportesVendedorCanal: boolean
  reportesPorSede: boolean
  soportePrioritario: boolean
  mensualidad: number
  implementacion: number
  disponible: boolean
}

// Tabla 8 del proyecto: planes de suscripción propuestos
export const PLANES_DETALLE: Record<PlanId, LimitesPlan> = {
  BASICO: { usuarios: 2, establecimientos: 1, reportesVendedorCanal: false, reportesPorSede: false, soportePrioritario: false, mensualidad: 119, implementacion: 350, disponible: true },
  PYME: { usuarios: 5, establecimientos: 1, reportesVendedorCanal: true, reportesPorSede: false, soportePrioritario: false, mensualidad: 219, implementacion: 500, disponible: true },
  MULTISEDE: { usuarios: 15, establecimientos: 3, reportesVendedorCanal: true, reportesPorSede: true, soportePrioritario: true, mensualidad: 349, implementacion: 700, disponible: false },
}
