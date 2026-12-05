import type { Canal, Destino, MetodoPago, PlanId, Rol } from './types'

const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', minimumFractionDigits: 2 })
export const soles = (n: number) => money.format(n).replace('PEN', 'S/')

const dFmt = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dtFmt = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const fecha = (iso: string) => dFmt.format(new Date(iso))
export const fechaHora = (iso: string) => dtFmt.format(new Date(iso))
export const hoyLargo = () =>
  new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

export const isoDate = (d: Date) => {
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const pad = (n: number, w = 5) => String(n).padStart(w, '0')
export const round2 = (n: number) => Math.round(n * 100) / 100

export const CANALES: Record<Canal, string> = {
  TIENDA: 'Tienda física',
  WHATSAPP: 'WhatsApp',
  TELEFONO: 'Llamada telefónica',
  WEB: 'Página web',
}
export const CANALES_DIRECTOS = ['TIENDA', 'WHATSAPP', 'TELEFONO'] as const

export const DESTINOS: Record<Destino, string> = { LIMA: 'Lima', PROVINCIA: 'Provincia' }

export const METODOS: Record<MetodoPago, string> = {
  EFECTIVO: 'Efectivo',
  YAPE: 'Yape',
  PLIN: 'Plin',
  TRANSFERENCIA: 'Transferencia bancaria',
  TARJETA: 'Tarjeta (POS)',
}

export const ROLES: Record<Rol, string> = { ADMIN: 'Administrador', VENDEDOR: 'Vendedor' }

export const PLANES: Record<PlanId, string> = { BASICO: 'Básico', PYME: 'PYME', MULTISEDE: 'Multisede' }

export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
