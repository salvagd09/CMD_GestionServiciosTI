// Módulos: Ventas y pedidos · Pagos y saldos
// Reglas del proceso BPMN:
//  - Canales directos (tienda, WhatsApp, llamada): la venta se confirma al registrarse.
//  - Canal web: solo catálogo. El pedido queda PENDIENTE hasta validar el abono:
//    80 % para Lima (20 % contra entrega) y 100 % para provincias.
//  - El stock de catálogo se descuenta únicamente al confirmar la venta efectiva.
//  - Los pedidos personalizados (cotizaciones) no afectan el stock de muebles terminados.
import { CANALES, pad, round2, soles, uid } from '../core/format'
import type { Canal, Database, Destino, ItemCatalogo, MetodoPago, OrigenVenta, TipoPago, Venta } from '../core/types'
import { ahora, clonar, exigir, validar, type Ctx, type Resultado } from './common'
import { registrarMovimiento, verificarStock } from './productos'

export const subtotal = (items: ItemCatalogo[]) => round2(items.reduce((s, i) => s + i.cantidad * i.precioUnit, 0))

export const pagado = (v: Venta) => round2(v.pagos.filter((p) => p.estado === 'VALIDADO').reduce((s, p) => s + p.monto, 0))
export const porValidar = (v: Venta) => round2(v.pagos.filter((p) => p.estado === 'POR_VALIDAR').reduce((s, p) => s + p.monto, 0))
export const saldo = (v: Venta) => round2(v.total - pagado(v))

/** Porcentaje de abono exigido antes de registrar el pedido web. */
export const porcentajeAbono = (canal: Canal, destino: Destino) => (canal !== 'WEB' ? 0 : destino === 'LIMA' ? 0.8 : 1)
export const abonoRequerido = (v: Pick<Venta, 'canal' | 'destino' | 'total'>) => round2(v.total * porcentajeAbono(v.canal, v.destino))

export type EstadoCobro = 'PAGADO' | 'SALDO' | 'SIN_PAGO'
export function estadoCobro(v: Venta): EstadoCobro {
  const p = pagado(v)
  if (p >= v.total - 0.009) return 'PAGADO'
  return p > 0 ? 'SALDO' : 'SIN_PAGO'
}

export interface PagoInput {
  monto: number
  metodo: MetodoPago
  nroOperacion: string
  observacion?: string
}

export interface VentaInput {
  clienteId: string
  canal: Canal
  origen: OrigenVenta
  proformaId?: string
  cotizacionId?: string
  items: ItemCatalogo[]
  descuento: number
  destino: Destino
  direccionEntrega: string
  comprobanteSunat: string
  notas: string
  pago?: PagoInput
}

function confirmar(d: Database, ctx: Ctx, v: Venta) {
  if (v.origen !== 'COTIZACION' && !v.stockDescontado) {
    verificarStock(d, v.items)
    for (const it of v.items) {
      const p = d.productos.find((x) => x.id === it.productoId)!
      registrarMovimiento(d, ctx, p, 'VENTA', -it.cantidad, `Venta ${v.numero}`, v.id)
    }
    v.stockDescontado = true
  }
  v.estado = 'CONFIRMADA'
  v.fechaConfirmacion = ahora()
}

export function registrarVenta(db: Database, ctx: Ctx, input: VentaInput): Resultado<string> {
  exigir(ctx, 'ventas.registrar')
  const d = clonar(db)
  validar(d.clientes.some((c) => c.id === input.clienteId), 'Selecciona o registra al cliente.')
  validar(!(input.canal === 'WEB' && input.origen !== 'CATALOGO'), 'La página web es un canal exclusivo para productos de catálogo.')

  let total: number
  if (input.origen === 'COTIZACION') {
    const ct = d.cotizaciones.find((c) => c.id === input.cotizacionId)
    validar(ct, 'Selecciona la cotización a medida que se convertirá en venta.')
    validar(ct.estado === 'EN_EVALUACION' || ct.estado === 'ACEPTADA', 'La cotización ya fue convertida o rechazada.')
    total = ct.precioAcordado
    input.items = []
  } else {
    validar(input.items.length > 0, 'Agrega al menos un producto del catálogo.')
    validar(input.items.every((i) => Number.isInteger(i.cantidad) && i.cantidad > 0), 'Las cantidades deben ser enteros mayores a cero.')
    validar(input.descuento >= 0, 'El descuento no puede ser negativo.')
    total = round2(subtotal(input.items) - input.descuento)
    validar(total > 0, 'El total de la venta debe ser mayor a cero.')
  }
  if (input.pago) {
    validar(input.pago.monto > 0, 'El monto del pago debe ser mayor a cero.')
    validar(input.pago.monto <= total + 0.009, 'El pago no puede superar el total de la venta.')
  }

  d.seq.venta++
  const v: Venta = {
    id: uid(), numero: `V-${pad(d.seq.venta)}`, fecha: ahora(), clienteId: input.clienteId, vendedorId: ctx.user.id,
    canal: input.canal, origen: input.origen, proformaId: input.proformaId, cotizacionId: input.cotizacionId,
    items: input.items, descuento: input.origen === 'COTIZACION' ? 0 : input.descuento, total,
    destino: input.destino, direccionEntrega: input.direccionEntrega, pagos: [], estado: 'PENDIENTE',
    stockDescontado: false, comprobanteSunat: input.comprobanteSunat.trim(), notas: input.notas,
  }

  if (input.pago) {
    const esWeb = input.canal === 'WEB'
    const tipo: TipoPago = input.pago.monto >= total - 0.009 ? 'PAGO_TOTAL' : 'ABONO'
    v.pagos.push({
      id: uid(), fecha: ahora(), monto: round2(input.pago.monto), metodo: input.pago.metodo, tipo, nroOperacion: input.pago.nroOperacion,
      estado: esWeb ? 'POR_VALIDAR' : 'VALIDADO', registradoPor: ctx.user.id, validadoPor: esWeb ? undefined : ctx.user.id,
      observacion: input.pago.observacion,
    })
  }

  // Canales directos: compra confirmada → venta efectiva
  if (input.canal !== 'WEB') confirmar(d, ctx, v)

  if (input.proformaId) {
    const pf = d.proformas.find((p) => p.id === input.proformaId)
    if (pf) { pf.estado = 'CONVERTIDA'; pf.ventaId = v.id }
  }
  if (input.cotizacionId) {
    const ct = d.cotizaciones.find((c) => c.id === input.cotizacionId)
    if (ct) { ct.estado = 'CONVERTIDA'; ct.ventaId = v.id }
  }
  d.ventas.push(v)
  const detalle = `${v.numero} · ${CANALES[v.canal]} · ${soles(v.total)}${v.estado === 'PENDIENTE' ? ' (pendiente de validar abono)' : ''}`
  return { db: d, data: v.id, log: { accion: input.canal === 'WEB' ? 'Registrar solicitud web' : 'Registrar venta', modulo: 'Ventas y pedidos', detalle } }
}

export function registrarPago(db: Database, ctx: Ctx, ventaId: string, input: PagoInput & { contraEntrega?: boolean }): Resultado {
  exigir(ctx, 'pagos.validar')
  const d = clonar(db)
  const v = d.ventas.find((x) => x.id === ventaId)
  validar(v, 'Venta no encontrada.')
  validar(v.estado !== 'ANULADA', 'La venta está anulada.')
  validar(input.monto > 0, 'El monto debe ser mayor a cero.')
  const pendiente = round2(v.total - pagado(v) - porValidar(v))
  validar(input.monto <= pendiente + 0.009, `El monto supera lo pendiente de pago (${soles(pendiente)}).`)
  if (v.canal === 'WEB' && v.estado === 'PENDIENTE') validar(!input.contraEntrega, 'El saldo contra entrega solo se registra cuando el pedido ya fue confirmado.')
  // Pagos web en línea requieren validación manual; efectivo en tienda o contra entrega se valida al registrar
  const requiereValidacion = v.canal === 'WEB' && !input.contraEntrega
  const tipo: TipoPago = v.estado === 'CONFIRMADA' && pagado(v) > 0 ? 'SALDO' : input.monto >= v.total - 0.009 ? 'PAGO_TOTAL' : 'ABONO'
  v.pagos.push({
    id: uid(), fecha: ahora(), monto: round2(input.monto), metodo: input.metodo, tipo, nroOperacion: input.nroOperacion,
    estado: requiereValidacion ? 'POR_VALIDAR' : 'VALIDADO', registradoPor: ctx.user.id,
    validadoPor: requiereValidacion ? undefined : ctx.user.id,
    observacion: input.contraEntrega ? 'Saldo cobrado contra entrega' : input.observacion,
  })
  return { db: d, log: { accion: input.contraEntrega ? 'Registrar saldo contra entrega' : 'Registrar pago', modulo: 'Pagos y saldos', detalle: `${v.numero} · ${soles(input.monto)}${requiereValidacion ? ' (por validar)' : ''}` } }
}

export function validarPago(db: Database, ctx: Ctx, ventaId: string, pagoId: string, aprobar: boolean, observacion = ''): Resultado<{ confirmada: boolean }> {
  exigir(ctx, 'pagos.validar')
  const d = clonar(db)
  const v = d.ventas.find((x) => x.id === ventaId)
  validar(v, 'Venta no encontrada.')
  const p = v.pagos.find((x) => x.id === pagoId)
  validar(p && p.estado === 'POR_VALIDAR', 'El pago ya fue procesado.')
  p.estado = aprobar ? 'VALIDADO' : 'RECHAZADO'
  p.validadoPor = ctx.user.id
  if (observacion) p.observacion = observacion
  let confirmada = false
  if (aprobar && v.estado === 'PENDIENTE' && pagado(v) >= abonoRequerido(v) - 0.009) {
    confirmar(d, ctx, v) // lanza error si no hay stock: la solicitud se mantiene pendiente
    confirmada = true
  }
  const detalle = `${v.numero} · ${soles(p.monto)} · ${aprobar ? 'validado' : 'rechazado'}${confirmada ? ' → pedido confirmado y stock descontado' : ''}`
  return { db: d, data: { confirmada }, log: { accion: aprobar ? 'Validar abono' : 'Rechazar abono', modulo: 'Pagos y saldos', detalle } }
}

export function anularVenta(db: Database, ctx: Ctx, ventaId: string, motivo: string): Resultado {
  exigir(ctx, 'ventas.supervisar')
  validar(motivo.trim(), 'Indica el motivo de la anulación.')
  const d = clonar(db)
  const v = d.ventas.find((x) => x.id === ventaId)
  validar(v && v.estado !== 'ANULADA', 'La venta no existe o ya está anulada.')
  if (v.stockDescontado) {
    for (const it of v.items) {
      const p = d.productos.find((x) => x.id === it.productoId)
      if (p) registrarMovimiento(d, ctx, p, 'ANULACION', it.cantidad, `Anulación ${v.numero}`, v.id)
    }
    v.stockDescontado = false
  }
  v.estado = 'ANULADA'
  v.notas = `${v.notas}\nAnulada: ${motivo.trim()}`.trim()
  return { db: d, log: { accion: 'Anular venta', modulo: 'Ventas y pedidos', detalle: `${v.numero} · ${motivo.trim()}` } }
}

export function actualizarComprobante(db: Database, ctx: Ctx, ventaId: string, comprobante: string): Resultado {
  validar(ctx.user.rol === 'VENDEDOR' || ctx.user.rol === 'ADMIN', 'Sin permisos.')
  const d = clonar(db)
  const v = d.ventas.find((x) => x.id === ventaId)
  validar(v, 'Venta no encontrada.')
  v.comprobanteSunat = comprobante.trim()
  return { db: d, log: { accion: 'Registrar comprobante SUNAT', modulo: 'Ventas y pedidos', detalle: `${v.numero} · ${comprobante.trim() || '(sin número)'}` } }
}
