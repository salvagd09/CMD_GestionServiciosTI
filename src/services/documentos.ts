// Módulos: Proformas (catálogo) y Cotizaciones a medida.
// Son referencias comerciales: NO generan movimientos de inventario.
import { pad, round2, soles, uid } from '../core/format'
import type { CanalDirecto, Cotizacion, Database, EstadoProforma, ItemCatalogo, Proforma } from '../core/types'
import { ahora, clonar, exigir, validar, type Ctx, type Resultado } from './common'
import { subtotal } from './ventas'

export interface ProformaInput {
  clienteId: string
  canal: CanalDirecto
  items: ItemCatalogo[]
  descuento: number
  validezDias: number
  notas: string
}

export const totalProforma = (p: Pick<Proforma, 'items' | 'descuento'>) => round2(subtotal(p.items) - p.descuento)

/** Estado efectivo: una proforma vigente cuyo plazo pasó se muestra como vencida. */
export function estadoProforma(p: Proforma): EstadoProforma {
  if (p.estado !== 'VIGENTE') return p.estado
  const vence = new Date(p.fecha)
  vence.setDate(vence.getDate() + p.validezDias)
  return vence < new Date() ? 'VENCIDA' : 'VIGENTE'
}

export function crearProforma(db: Database, ctx: Ctx, input: ProformaInput): Resultado<string> {
  exigir(ctx, 'proformas.generar')
  validar(db.clientes.some((c) => c.id === input.clienteId), 'Selecciona o registra al cliente.')
  validar(input.items.length > 0, 'Agrega al menos un producto del catálogo.')
  validar(input.items.every((i) => Number.isInteger(i.cantidad) && i.cantidad > 0), 'Las cantidades deben ser enteros mayores a cero.')
  validar(input.validezDias >= 1 && input.validezDias <= 60, 'La validez debe estar entre 1 y 60 días.')
  validar(totalProforma(input) > 0, 'El total debe ser mayor a cero.')
  const d = clonar(db)
  d.seq.proforma++
  const pf: Proforma = { ...input, id: uid(), numero: `PF-${pad(d.seq.proforma)}`, fecha: ahora(), vendedorId: ctx.user.id, estado: 'VIGENTE' }
  d.proformas.push(pf)
  return { db: d, data: pf.id, log: { accion: 'Generar proforma', modulo: 'Proformas', detalle: `${pf.numero} · ${soles(totalProforma(pf))}` } }
}

export function anularProforma(db: Database, ctx: Ctx, id: string): Resultado {
  exigir(ctx, 'proformas.generar')
  const d = clonar(db)
  const pf = d.proformas.find((p) => p.id === id)
  validar(pf && pf.estado === 'VIGENTE', 'Solo se pueden anular proformas vigentes.')
  pf.estado = 'ANULADA'
  return { db: d, log: { accion: 'Anular proforma', modulo: 'Proformas', detalle: pf.numero } }
}

export type CotizacionInput = Omit<Cotizacion, 'id' | 'numero' | 'fecha' | 'vendedorId' | 'estado' | 'ventaId'> & { id?: string }

export function guardarCotizacion(db: Database, ctx: Ctx, input: CotizacionInput): Resultado<string> {
  exigir(ctx, 'cotizaciones.generar')
  validar(db.clientes.some((c) => c.id === input.clienteId), 'Selecciona o registra al cliente.')
  validar(input.tipoMueble.trim(), 'Indica el tipo de mueble.')
  validar(input.ancho > 0 && input.alto > 0 && input.profundidad > 0, 'Registra las medidas (ancho, alto y profundidad) en centímetros.')
  validar(input.material.trim(), 'Indica el material.')
  validar(input.precioAcordado > 0, 'Registra el precio acordado con el cliente.')
  validar(input.plazoEntregaDias > 0, 'Indica el plazo de entrega estimado.')
  const d = clonar(db)
  if (input.id) {
    const ct = d.cotizaciones.find((c) => c.id === input.id)
    validar(ct && ct.estado === 'EN_EVALUACION', 'Solo se pueden editar cotizaciones en evaluación.')
    Object.assign(ct, { ...input, id: ct.id })
    return { db: d, data: ct.id, log: { accion: 'Actualizar cotización', modulo: 'Cotizaciones a medida', detalle: `${ct.numero} · ${soles(ct.precioAcordado)}` } }
  }
  d.seq.cotizacion++
  const ct: Cotizacion = { ...input, id: uid(), numero: `CT-${pad(d.seq.cotizacion)}`, fecha: ahora(), vendedorId: ctx.user.id, estado: 'EN_EVALUACION' }
  d.cotizaciones.push(ct)
  return { db: d, data: ct.id, log: { accion: 'Registrar cotización a medida', modulo: 'Cotizaciones a medida', detalle: `${ct.numero} · ${ct.tipoMueble} · ${soles(ct.precioAcordado)}` } }
}

export function cambiarEstadoCotizacion(db: Database, ctx: Ctx, id: string, estado: 'ACEPTADA' | 'RECHAZADA'): Resultado {
  exigir(ctx, 'cotizaciones.generar')
  const d = clonar(db)
  const ct = d.cotizaciones.find((c) => c.id === id)
  validar(ct && ct.estado === 'EN_EVALUACION', 'La cotización ya no está en evaluación.')
  ct.estado = estado
  return { db: d, log: { accion: estado === 'ACEPTADA' ? 'Cotización aceptada' : 'Cotización rechazada', modulo: 'Cotizaciones a medida', detalle: ct.numero } }
}
