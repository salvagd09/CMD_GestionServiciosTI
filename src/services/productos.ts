// Módulo: Productos e inventario
import { pad, uid } from '../core/format'
import type { Database, ItemCatalogo, Producto, TipoMovimiento } from '../core/types'
import { ahora, clonar, exigir, validar, type Ctx, type Resultado } from './common'

export type ProductoInput = Omit<Producto, 'id' | 'codigo' | 'stock'> & { id?: string; stockInicial?: number }

export function guardarProducto(db: Database, ctx: Ctx, input: ProductoInput): Resultado<string> {
  exigir(ctx, 'productos.gestionar')
  validar(input.nombre.trim(), 'El nombre del producto es obligatorio.')
  validar(input.categoria.trim(), 'La categoría es obligatoria.')
  validar(input.precio > 0, 'El precio debe ser mayor a cero.')
  validar(input.stockMinimo >= 0, 'El stock mínimo no puede ser negativo.')
  validar(!input.imagen || /^(https:\/\/|data:image\/)/.test(input.imagen), 'La foto del producto no es válida.')
  const d = clonar(db)
  if (input.id) {
    const p = d.productos.find((x) => x.id === input.id)
    validar(p, 'Producto no encontrado.')
    Object.assign(p, { ...input, id: p.id, codigo: p.codigo, stock: p.stock })
    return { db: d, data: p.id, log: { accion: 'Actualizar producto', modulo: 'Productos e inventario', detalle: `${p.codigo} · ${p.nombre}` } }
  }
  d.seq.producto++
  const stock = Math.max(0, Math.floor(input.stockInicial ?? 0))
  const nuevo: Producto = {
    id: uid(), codigo: `CMD-${pad(d.seq.producto, 3)}`, nombre: input.nombre.trim(), categoria: input.categoria.trim(),
    descripcion: input.descripcion, medidas: input.medidas, color: input.color, precio: input.precio,
    stock, stockMinimo: input.stockMinimo, activo: input.activo, imagen: input.imagen || undefined,
  }
  d.productos.push(nuevo)
  if (stock > 0) registrarMovimiento(d, ctx, nuevo, 'ENTRADA', stock, 'Stock inicial del producto')
  return { db: d, data: nuevo.id, log: { accion: 'Crear producto', modulo: 'Productos e inventario', detalle: `${nuevo.codigo} · ${nuevo.nombre}` } }
}

export function cambiarEstadoProducto(db: Database, ctx: Ctx, id: string): Resultado {
  exigir(ctx, 'productos.gestionar')
  const d = clonar(db)
  const p = d.productos.find((x) => x.id === id)
  validar(p, 'Producto no encontrado.')
  p.activo = !p.activo
  return { db: d, log: { accion: p.activo ? 'Activar producto' : 'Desactivar producto', modulo: 'Productos e inventario', detalle: `${p.codigo} · ${p.nombre}` } }
}

export function ajustarStock(
  db: Database, ctx: Ctx, input: { productoId: string; tipo: 'ENTRADA' | 'SALIDA' | 'AJUSTE'; cantidad: number; motivo: string },
): Resultado {
  exigir(ctx, 'inventario.gestionar')
  validar(Number.isInteger(input.cantidad) && input.cantidad >= 0, 'La cantidad debe ser un número entero positivo.')
  validar(input.motivo.trim(), 'Indica el motivo del movimiento.')
  const d = clonar(db)
  const p = d.productos.find((x) => x.id === input.productoId)
  validar(p, 'Producto no encontrado.')
  let delta = input.cantidad
  if (input.tipo === 'SALIDA') delta = -input.cantidad
  if (input.tipo === 'AJUSTE') delta = input.cantidad - p.stock // cantidad = conteo físico
  validar(input.tipo === 'AJUSTE' || input.cantidad > 0, 'La cantidad debe ser mayor a cero.')
  validar(p.stock + delta >= 0, `Stock insuficiente: solo hay ${p.stock} unidades.`)
  registrarMovimiento(d, ctx, p, input.tipo, delta, input.motivo.trim())
  return { db: d, log: { accion: 'Movimiento de inventario', modulo: 'Productos e inventario', detalle: `${input.tipo} ${delta > 0 ? '+' : ''}${delta} · ${p.codigo} (${p.stock} en stock)` } }
}

/** Reposición: registra la llegada de stock nuevo (ENTRADA). Disponible para vendedores y administrador. */
export function reponerStock(db: Database, ctx: Ctx, input: { productoId: string; cantidad: number; motivo: string }): Resultado {
  exigir(ctx, 'inventario.reponer')
  validar(Number.isInteger(input.cantidad) && input.cantidad > 0, 'La cantidad debe ser un número entero mayor a cero.')
  validar(input.cantidad <= 10000, 'La cantidad es demasiado grande; revisa el número ingresado.')
  validar(input.motivo.trim(), 'Indica el motivo o la guía de la reposición.')
  const d = clonar(db)
  const p = d.productos.find((x) => x.id === input.productoId)
  validar(p, 'Producto no encontrado.')
  registrarMovimiento(d, ctx, p, 'ENTRADA', input.cantidad, input.motivo.trim())
  return { db: d, log: { accion: 'Reposición de stock', modulo: 'Productos e inventario', detalle: `ENTRADA +${input.cantidad} · ${p.codigo} (${p.stock} en stock)` } }
}

/** Modifica `d` en el sitio. Uso interno de los servicios. */
export function registrarMovimiento(d: Database, ctx: Ctx, p: Producto, tipo: TipoMovimiento, delta: number, motivo: string, referencia?: string) {
  p.stock += delta
  d.movimientos.push({ id: uid(), fecha: ahora(), productoId: p.id, tipo, cantidad: delta, stockResultante: p.stock, motivo, usuarioId: ctx.user.id, referencia })
}

export function verificarStock(d: Database, items: ItemCatalogo[]) {
  for (const it of items) {
    const p = d.productos.find((x) => x.id === it.productoId)
    validar(p, 'Uno de los productos ya no existe en el catálogo.')
    validar(p.stock >= it.cantidad, `Stock insuficiente para "${p.nombre}": disponible ${p.stock}, solicitado ${it.cantidad}.`)
  }
}

export const categorias = (db: Database) => [...new Set(db.productos.map((p) => p.categoria))].sort()
export const stockBajo = (db: Database) => db.productos.filter((p) => p.activo && p.stock <= p.stockMinimo)
