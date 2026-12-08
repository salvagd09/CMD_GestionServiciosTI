// Modelo de dominio del Sistema Gestor de Ventas (capa de persistencia simulada)

export type PlanId = 'BASICO' | 'PYME' | 'MULTISEDE'
export type Rol = 'ADMIN' | 'VENDEDOR'
export type Canal = 'TIENDA' | 'WHATSAPP' | 'TELEFONO' | 'WEB'
export type CanalDirecto = Exclude<Canal, 'WEB'>
export type Destino = 'LIMA' | 'PROVINCIA'
export type MetodoPago = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TRANSFERENCIA' | 'TARJETA'

export interface Empresa {
  id: string
  codigo: string
  razonSocial: string
  nombreComercial: string
  ruc: string
  direccion: string
  telefono: string
  plan: PlanId
}

export interface Usuario {
  id: string
  nombre: string
  email: string
  password: string // solo demo: en producción se valida en el servidor
  rol: Rol
  activo: boolean
  creadoEn: string
}

export interface Cliente {
  id: string
  tipoDoc: 'DNI' | 'RUC' | 'CE'
  numDoc: string
  nombre: string
  telefono: string
  email: string
  direccion: string
  distrito: string
  notas: string
  creadoEn: string
}

export interface Producto {
  id: string
  codigo: string
  nombre: string
  categoria: string
  descripcion: string
  medidas: string
  color: string
  precio: number
  stock: number
  stockMinimo: number
  activo: boolean
  /** URL de la foto (Supabase Storage) o data URL en modo demo; vacío = ícono de la categoría */
  imagen?: string
}

export type TipoMovimiento = 'ENTRADA' | 'SALIDA' | 'AJUSTE' | 'VENTA' | 'ANULACION'

export interface MovimientoInventario {
  id: string
  fecha: string
  productoId: string
  tipo: TipoMovimiento
  cantidad: number // positivo = entra, negativo = sale
  stockResultante: number
  motivo: string
  usuarioId: string
  referencia?: string
}

export interface ItemCatalogo {
  productoId: string
  cantidad: number
  precioUnit: number
}

export type EstadoProforma = 'VIGENTE' | 'CONVERTIDA' | 'VENCIDA' | 'ANULADA'

export interface Proforma {
  id: string
  numero: string
  fecha: string
  clienteId: string
  vendedorId: string
  canal: CanalDirecto
  items: ItemCatalogo[]
  descuento: number
  validezDias: number
  notas: string
  estado: EstadoProforma
  ventaId?: string
}

export type EstadoCotizacion = 'EN_EVALUACION' | 'ACEPTADA' | 'RECHAZADA' | 'CONVERTIDA'

export interface Cotizacion {
  id: string
  numero: string
  fecha: string
  clienteId: string
  vendedorId: string
  canal: CanalDirecto
  tipoMueble: string
  descripcion: string
  ancho: number
  alto: number
  profundidad: number
  material: string
  color: string
  especificaciones: string
  precioAcordado: number
  plazoEntregaDias: number
  estado: EstadoCotizacion
  ventaId?: string
}

export type EstadoPago = 'POR_VALIDAR' | 'VALIDADO' | 'RECHAZADO'
export type TipoPago = 'PAGO_TOTAL' | 'ABONO' | 'SALDO'

export interface Pago {
  id: string
  fecha: string
  monto: number
  metodo: MetodoPago
  tipo: TipoPago
  nroOperacion: string
  estado: EstadoPago
  registradoPor: string
  validadoPor?: string
  observacion?: string
}

/** PENDIENTE: solicitud registrada aún sin confirmar (p. ej. web sin abono validado). */
export type EstadoVenta = 'PENDIENTE' | 'CONFIRMADA' | 'ANULADA'
export type OrigenVenta = 'CATALOGO' | 'PROFORMA' | 'COTIZACION'

export interface Venta {
  id: string
  numero: string
  fecha: string
  fechaConfirmacion?: string
  clienteId: string
  vendedorId: string
  canal: Canal
  origen: OrigenVenta
  proformaId?: string
  cotizacionId?: string
  items: ItemCatalogo[] // vacío en pedidos personalizados
  descuento: number
  total: number
  destino: Destino
  direccionEntrega: string
  pagos: Pago[]
  estado: EstadoVenta
  stockDescontado: boolean
  comprobanteSunat: string // referencia de la boleta/factura emitida en SUNAT
  notas: string
}

export interface RegistroAuditoria {
  id: string
  fecha: string
  usuarioId: string
  accion: string
  modulo: string
  detalle: string
}

/** Invitación pendiente de un usuario (solo en modo Supabase). */
export interface Invitacion {
  id: string
  email: string
  nombre: string
  rol: Rol
  creadoEn: string
}

/** Recordatorio de cobro generado por la tarea programada del backend (solo en modo Supabase). */
export interface RecordatorioCobro {
  id: string
  ventaId: string
  vendedorId: string
  saldo: number
  diasPendiente: number
  creadoEn: string
  notificadoEn?: string
}

export interface Database {
  version: number
  empresa: Empresa
  usuarios: Usuario[]
  clientes: Cliente[]
  productos: Producto[]
  movimientos: MovimientoInventario[]
  proformas: Proforma[]
  cotizaciones: Cotizacion[]
  ventas: Venta[]
  auditoria: RegistroAuditoria[]
  invitaciones?: Invitacion[]
  recordatorios?: RecordatorioCobro[]
  seq: { venta: number; proforma: number; cotizacion: number; producto: number }
}
