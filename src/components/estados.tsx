import type { EstadoCotizacion, EstadoPago, EstadoProforma, EstadoVenta, Producto, Venta } from '../core/types'
import { estadoCobro } from '../services/ventas'
import { Badge } from './ui'

export const EstadoVentaBadge = ({ v }: { v: Venta }) => {
  const e: EstadoVenta = v.estado
  if (e === 'ANULADA') return <Badge tono="gris">Anulada</Badge>
  if (e === 'PENDIENTE') return <Badge tono="warn">Pendiente de abono</Badge>
  return <Badge tono="ok">Confirmada</Badge>
}

export const CobroBadge = ({ v }: { v: Venta }) => {
  if (v.estado === 'ANULADA') return <span className="texto-sec">—</span>
  const c = estadoCobro(v)
  return c === 'PAGADO' ? <Badge tono="ok">Pagado</Badge> : c === 'SALDO' ? <Badge tono="warn">Saldo pendiente</Badge> : <Badge tono="err">Sin pago</Badge>
}

export const EstadoPagoBadge = ({ e }: { e: EstadoPago }) =>
  e === 'VALIDADO' ? <Badge tono="ok">Validado</Badge> : e === 'POR_VALIDAR' ? <Badge tono="warn">Por validar</Badge> : <Badge tono="err">Rechazado</Badge>

export const EstadoProformaBadge = ({ e }: { e: EstadoProforma }) =>
  ({ VIGENTE: <Badge tono="info">Vigente</Badge>, CONVERTIDA: <Badge tono="ok">Convertida en venta</Badge>, VENCIDA: <Badge tono="gris">Vencida</Badge>, ANULADA: <Badge tono="gris">Anulada</Badge> })[e]

export const EstadoCotizacionBadge = ({ e }: { e: EstadoCotizacion }) =>
  ({ EN_EVALUACION: <Badge tono="warn">En evaluación</Badge>, ACEPTADA: <Badge tono="info">Aceptada</Badge>, RECHAZADA: <Badge tono="gris">Rechazada</Badge>, CONVERTIDA: <Badge tono="ok">Convertida en venta</Badge> })[e]

export const StockBadge = ({ p }: { p: Producto }) =>
  p.stock === 0 ? <Badge tono="err">Agotado</Badge> : p.stock <= p.stockMinimo ? <Badge tono="warn">Stock bajo · {p.stock}</Badge> : <Badge tono="ok">Disponible · {p.stock}</Badge>
