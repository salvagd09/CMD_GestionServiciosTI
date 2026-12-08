// Fachada de la capa de aplicación: las pantallas llaman a estas acciones sin saber
// si los datos viven en el navegador (modo demo) o en Supabase (PostgreSQL).
import { aDataUrl } from '../core/imagen'
import type { Database, PlanId } from '../core/types'
import { guardarCliente, type ClienteInput } from './clientes'
import { ReglaNegocioError, type Ctx, type Resultado } from './common'
import {
  anularProforma, cambiarEstadoCotizacion, crearProforma, guardarCotizacion, type CotizacionInput, type ProformaInput,
} from './documentos'
import { ajustarStock, cambiarEstadoProducto, guardarProducto, reponerStock, type ProductoInput } from './productos'
import { cambiarPlan, guardarUsuario, type UsuarioInput } from './usuarios'
import {
  actualizarComprobante, anularVenta, registrarPago, registrarVenta, validarPago, type PagoInput, type VentaInput,
} from './ventas'

export type AjusteInput = { productoId: string; tipo: 'ENTRADA' | 'SALIDA' | 'AJUSTE'; cantidad: number; motivo: string }
export type ReposicionInput = { productoId: string; cantidad: number; motivo: string }
export type PagoRegistroInput = PagoInput & { contraEntrega?: boolean }

export interface Acciones {
  guardarCliente(input: ClienteInput): Promise<string>
  guardarProducto(input: ProductoInput): Promise<string>
  cambiarEstadoProducto(id: string): Promise<void>
  ajustarStock(input: AjusteInput): Promise<void>
  reponerStock(input: ReposicionInput): Promise<void>
  /** Sube una foto ya preparada (JPEG reducido) y devuelve su URL para guardarla en el producto. */
  subirImagenProducto(foto: Blob): Promise<string>
  crearProforma(input: ProformaInput): Promise<string>
  anularProforma(id: string): Promise<void>
  guardarCotizacion(input: CotizacionInput): Promise<string>
  cambiarEstadoCotizacion(id: string, estado: 'ACEPTADA' | 'RECHAZADA'): Promise<void>
  registrarVenta(input: VentaInput): Promise<string>
  registrarPago(ventaId: string, input: PagoRegistroInput): Promise<void>
  validarPago(ventaId: string, pagoId: string, aprobar: boolean, observacion?: string): Promise<{ confirmada: boolean }>
  anularVenta(ventaId: string, motivo: string): Promise<void>
  actualizarComprobante(ventaId: string, comprobante: string): Promise<void>
  guardarUsuario(input: UsuarioInput): Promise<string>
  cancelarInvitacion(id: string): Promise<void>
  atenderRecordatorio(id: string): Promise<void>
  cambiarPlan(plan: PlanId): Promise<void>
}

/** Ejecuta un servicio puro sobre la base local, guarda el resultado y devuelve `data`. */
export type Aplicar = <T>(fn: (db: Database, ctx: Ctx) => Resultado<T>) => T

export function accionesLocales(aplicar: Aplicar): Acciones {
  const vacio = async (fn: (db: Database, ctx: Ctx) => Resultado) => { aplicar(fn) }
  return {
    guardarCliente: async (x) => aplicar((d, c) => guardarCliente(d, c, x))!,
    guardarProducto: async (x) => aplicar((d, c) => guardarProducto(d, c, x))!,
    cambiarEstadoProducto: (id) => vacio((d, c) => cambiarEstadoProducto(d, c, id)),
    ajustarStock: (x) => vacio((d, c) => ajustarStock(d, c, x)),
    reponerStock: (x) => vacio((d, c) => reponerStock(d, c, x)),
    subirImagenProducto: (foto) => aDataUrl(foto),
    crearProforma: async (x) => aplicar((d, c) => crearProforma(d, c, x))!,
    anularProforma: (id) => vacio((d, c) => anularProforma(d, c, id)),
    guardarCotizacion: async (x) => aplicar((d, c) => guardarCotizacion(d, c, x))!,
    cambiarEstadoCotizacion: (id, e) => vacio((d, c) => cambiarEstadoCotizacion(d, c, id, e)),
    registrarVenta: async (x) => aplicar((d, c) => registrarVenta(d, c, x))!,
    registrarPago: (id, x) => vacio((d, c) => registrarPago(d, c, id, x)),
    validarPago: async (v, p, a, o) => aplicar((d, c) => validarPago(d, c, v, p, a, o))!,
    anularVenta: (id, m) => vacio((d, c) => anularVenta(d, c, id, m)),
    actualizarComprobante: (id, x) => vacio((d, c) => actualizarComprobante(d, c, id, x)),
    guardarUsuario: async (x) => aplicar((d, c) => guardarUsuario(d, c, x))!,
    cancelarInvitacion: async () => { throw new ReglaNegocioError('Las invitaciones solo existen con Supabase.') },
    atenderRecordatorio: async () => { throw new ReglaNegocioError('Los recordatorios de cobro los genera el backend (modo Supabase).') },
    cambiarPlan: (p) => vacio((d, c) => cambiarPlan(d, c, p)),
  }
}
