// Módulo: Reportes (consultas de solo lectura)
import { isoDate, round2 } from '../core/format'
import type { Canal, Database, Venta } from '../core/types'

export interface Rango {
  desde: string // yyyy-mm-dd
  hasta: string
}

export const ventasEfectivas = (db: Database, r?: Rango) =>
  db.ventas.filter((v) => {
    if (v.estado !== 'CONFIRMADA') return false
    if (!r) return true
    const f = isoDate(new Date(v.fechaConfirmacion ?? v.fecha))
    return f >= r.desde && f <= r.hasta
  })

const sum = (vs: Venta[]) => round2(vs.reduce((s, v) => s + v.total, 0))

export function resumen(vs: Venta[]) {
  const total = sum(vs)
  return { total, cantidad: vs.length, ticket: vs.length ? round2(total / vs.length) : 0 }
}

export function porVendedor(db: Database, vs: Venta[]) {
  return db.usuarios
    .filter((u) => u.rol === 'VENDEDOR')
    .map((u) => {
      const mias = vs.filter((v) => v.vendedorId === u.id)
      return { id: u.id, etiqueta: u.nombre, valor: sum(mias), cantidad: mias.length }
    })
    .sort((a, b) => b.valor - a.valor)
}

export function porCanal(vs: Venta[]) {
  const canales: Canal[] = ['TIENDA', 'WHATSAPP', 'TELEFONO', 'WEB']
  return canales.map((c) => {
    const del = vs.filter((v) => v.canal === c)
    return { id: c, valor: sum(del), cantidad: del.length }
  })
}

export function topProductos(db: Database, vs: Venta[], n = 8) {
  const m = new Map<string, { unidades: number; monto: number }>()
  for (const v of vs) for (const it of v.items) {
    const x = m.get(it.productoId) ?? { unidades: 0, monto: 0 }
    x.unidades += it.cantidad
    x.monto += it.cantidad * it.precioUnit
    m.set(it.productoId, x)
  }
  return [...m.entries()]
    .map(([id, x]) => ({ id, etiqueta: db.productos.find((p) => p.id === id)?.nombre ?? '—', valor: x.unidades, monto: round2(x.monto) }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, n)
}

/** Serie por día (rangos ≤ 45 días) o por mes. */
export function serieTemporal(vs: Venta[], r: Rango) {
  const d0 = new Date(r.desde + 'T00:00:00')
  const d1 = new Date(r.hasta + 'T00:00:00')
  const dias = Math.round((d1.getTime() - d0.getTime()) / 86400000) + 1
  const porDia = dias <= 45
  const claves: string[] = []
  const cur = new Date(d0)
  while (cur <= d1) {
    const k = porDia ? isoDate(cur) : isoDate(cur).slice(0, 7)
    if (claves[claves.length - 1] !== k) claves.push(k)
    if (porDia) cur.setDate(cur.getDate() + 1)
    else cur.setMonth(cur.getMonth() + 1, 1)
  }
  const mapa = new Map(claves.map((k) => [k, { valor: 0, cantidad: 0 }]))
  for (const v of vs) {
    const f = isoDate(new Date(v.fechaConfirmacion ?? v.fecha))
    const k = porDia ? f : f.slice(0, 7)
    const x = mapa.get(k)
    if (x) { x.valor += v.total; x.cantidad++ }
  }
  const mes = new Intl.DateTimeFormat('es-PE', { month: 'short', year: '2-digit' })
  const dia = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short' })
  return claves.map((k) => ({
    id: k,
    etiqueta: porDia ? dia.format(new Date(k + 'T00:00:00')) : mes.format(new Date(k + '-01T00:00:00')),
    valor: round2(mapa.get(k)!.valor),
    cantidad: mapa.get(k)!.cantidad,
  }))
}

export function rangoPredefinido(clave: '7d' | '30d' | 'mes' | '90d' | '6m' | 'anio'): Rango {
  const hoy = new Date()
  const desde = new Date(hoy)
  if (clave === '7d') desde.setDate(hoy.getDate() - 6)
  if (clave === '30d') desde.setDate(hoy.getDate() - 29)
  if (clave === 'mes') desde.setDate(1)
  if (clave === '90d') desde.setDate(hoy.getDate() - 89)
  if (clave === '6m') { desde.setMonth(hoy.getMonth() - 5, 1) }
  if (clave === 'anio') desde.setMonth(0, 1)
  return { desde: isoDate(desde), hasta: isoDate(hoy) }
}
