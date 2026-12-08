// Capa de persistencia real: Supabase (PostgreSQL + Auth).
// Lee las tablas de la empresa (el RLS de la base filtra por empresa y rol) y las convierte
// al mismo modelo `Database` que usan las pantallas. Las escrituras con reglas de negocio
// se hacen con las funciones RPC definidas en supabase/01_esquema.sql.
import type { PostgrestError } from '@supabase/supabase-js'
import { supabase } from '../core/supabase'
import type {
  Canal, Cliente, Cotizacion, Database, RecordatorioCobro, Destino, EstadoCotizacion, EstadoPago, EstadoProforma, EstadoVenta, Invitacion,
  MetodoPago, MovimientoInventario, OrigenVenta, PlanId, Producto, Proforma, RegistroAuditoria, Rol, TipoMovimiento,
  TipoPago, Usuario, Venta,
} from '../core/types'
import type { Acciones } from '../services/acciones'
import { guardarCliente } from '../services/clientes'
import { exigir, ReglaNegocioError, type Ctx, type Resultado } from '../services/common'
import {
  anularProforma, cambiarEstadoCotizacion, crearProforma, guardarCotizacion,
} from '../services/documentos'
import { ajustarStock, cambiarEstadoProducto, guardarProducto, reponerStock } from '../services/productos'
import { cambiarPlan, guardarUsuario, usuariosActivos } from '../services/usuarios'
import { PLANES_DETALLE } from '../core/permissions'
import { PLANES } from '../core/format'
import { actualizarComprobante, anularVenta, registrarPago, registrarVenta, validarPago } from '../services/ventas'
import { DB_VERSION } from './seed'

const sb = () => {
  if (!supabase) throw new Error('Supabase no está configurado.')
  return supabase
}

// ---------------------------------------------------------------- fotos de productos (Supabase Storage)
const BUCKET_FOTOS = 'productos'

/** Borra del bucket una foto reemplazada o quitada. Si falla, solo queda un archivo sin usar. */
async function borrarFoto(url: string) {
  const marca = `/storage/v1/object/public/${BUCKET_FOTOS}/`
  const i = url.indexOf(marca)
  if (i < 0) return
  const { error: e } = await sb().storage.from(BUCKET_FOTOS).remove([decodeURIComponent(url.slice(i + marca.length))])
  if (e) console.warn('No se pudo borrar la foto anterior:', e.message)
}

// ---------------------------------------------------------------- errores
/** Convierte un error de PostgreSQL/PostgREST en un mensaje para el usuario. */
function error(e: PostgrestError | null): void {
  if (!e) return
  if (e.code === 'P0001') throw new ReglaNegocioError(e.message) // raise exception de las funciones
  if (e.code === '42501') throw new ReglaNegocioError('No tienes permisos para realizar esta acción.')
  if (e.code === '23505') throw new ReglaNegocioError('Ya existe un registro con esos datos.')
  if (e.code === '23514' || e.code === '22P02') throw new ReglaNegocioError('Algún dato no tiene un formato válido.')
  if (e.code === 'PGRST202') throw new ReglaNegocioError('Esta función aún no está instalada en la base de datos: ejecuta los scripts pendientes de la carpeta supabase/.')
  if (e.code === 'PGRST301' || e.message.includes('JWT')) throw new ReglaNegocioError('Tu sesión expiró. Vuelve a iniciar sesión.')
  console.error(e)
  throw new ReglaNegocioError(`Error del servidor: ${e.message}`)
}

// ---------------------------------------------------------------- filas de la base
interface FilaEmpresa { id: string; codigo: string; razon_social: string; nombre_comercial: string; ruc: string; direccion: string; telefono: string; plan: PlanId }
interface FilaPerfil { id: string; nombre: string; email: string; rol: Rol; activo: boolean; creado_en: string }
interface FilaInvitacion { id: string; email: string; nombre: string; rol: Rol; creado_en: string }
interface FilaCliente { id: string; tipo_doc: Cliente['tipoDoc']; num_doc: string; nombre: string; telefono: string; email: string; direccion: string; distrito: string; notas: string; creado_en: string }
interface FilaProducto { id: string; codigo: string; nombre: string; categoria: string; descripcion: string; medidas: string; color: string; precio: number; stock: number; stock_minimo: number; activo: boolean; imagen_url?: string }
interface FilaMovimiento { id: string; fecha: string; producto_id: string; tipo: TipoMovimiento; cantidad: number; stock_resultante: number; motivo: string; usuario_id: string | null; referencia: string | null }
interface FilaItem { producto_id: string; cantidad: number; precio_unit: number }
interface FilaProforma { id: string; numero: string; fecha: string; cliente_id: string; vendedor_id: string; canal: Exclude<Canal, 'WEB'>; descuento: number; validez_dias: number; notas: string; estado: EstadoProforma; venta_id: string | null; proforma_items: FilaItem[] }
interface FilaCotizacion { id: string; numero: string; fecha: string; cliente_id: string; vendedor_id: string; canal: Exclude<Canal, 'WEB'>; tipo_mueble: string; descripcion: string; ancho: number; alto: number; profundidad: number; material: string; color: string; especificaciones: string; precio_acordado: number; plazo_entrega_dias: number; estado: EstadoCotizacion; venta_id: string | null }
interface FilaPago { id: string; fecha: string; monto: number; metodo: MetodoPago; tipo: TipoPago; nro_operacion: string; estado: EstadoPago; registrado_por: string; validado_por: string | null; observacion: string }
interface FilaVenta { id: string; numero: string; fecha: string; fecha_confirmacion: string | null; cliente_id: string; vendedor_id: string; canal: Canal; origen: OrigenVenta; proforma_id: string | null; cotizacion_id: string | null; descuento: number; total: number; destino: Destino; direccion_entrega: string; estado: EstadoVenta; stock_descontado: boolean; comprobante_sunat: string; notas: string; venta_items: FilaItem[]; pagos: FilaPago[] }
interface FilaRecordatorio { id: string; venta_id: string; vendedor_id: string; saldo: number; dias_pendiente: number; creado_en: string; notificado_en: string | null }
interface FilaAuditoria { id: number; fecha: string; usuario_id: string | null; accion: string; modulo: string; detalle: string }

const LOTE = 1000 // PostgREST devuelve como máximo 1000 filas por consulta

async function todo<T>(tabla: string, select: string, orden: string, asc = true, limite = Infinity): Promise<T[]> {
  const filas: T[] = []
  for (let desde = 0; desde < limite; desde += LOTE) {
    const hasta = Math.min(desde + LOTE, limite) - 1
    const { data, error: e } = await sb().from(tabla).select(select).order(orden, { ascending: asc }).range(desde, hasta)
    error(e)
    const lote = (data ?? []) as unknown as T[]
    filas.push(...lote)
    if (lote.length < hasta - desde + 1) break
  }
  return filas
}

/** Recordatorios abiertos; si aún no se ejecutó 03_tareas_programadas.sql, la lista queda vacía. */
async function recordatoriosAbiertos(): Promise<RecordatorioCobro[]> {
  const { data, error: e } = await sb().from('recordatorios_cobro')
    .select('id, venta_id, vendedor_id, saldo, dias_pendiente, creado_en, notificado_en')
    .is('atendido_en', null).order('dias_pendiente', { ascending: false }).limit(LOTE)
  if (e) {
    if (e.code === '42P01' || e.code === 'PGRST205') return []
    error(e)
  }
  return ((data ?? []) as FilaRecordatorio[]).map((r) => ({
    id: r.id, ventaId: r.venta_id, vendedorId: r.vendedor_id, saldo: Number(r.saldo), diasPendiente: r.dias_pendiente,
    creadoEn: r.creado_en, notificadoEn: r.notificado_en ?? undefined,
  }))
}

const item = (i: FilaItem) => ({ productoId: i.producto_id, cantidad: i.cantidad, precioUnit: Number(i.precio_unit) })

/** Descarga los datos de la empresa del usuario autenticado. */
export async function cargarDesdeSupabase(): Promise<Database> {
  const { data: emp, error: e } = await sb().from('empresas').select('*').maybeSingle<FilaEmpresa>()
  error(e)
  if (!emp) throw new ReglaNegocioError('Tu usuario está desactivado o no pertenece a ninguna empresa.')

  const [perfiles, invitaciones, clientes, productos, movimientos, proformas, cotizaciones, ventas, auditoria, recordatorios] = await Promise.all([
    todo<FilaPerfil>('perfiles', '*', 'creado_en'),
    todo<FilaInvitacion>('invitaciones', 'id, email, nombre, rol, creado_en, usada_en', 'creado_en').then((r) => r.filter((x) => !(x as unknown as { usada_en: string | null }).usada_en)),
    todo<FilaCliente>('clientes', '*', 'creado_en'),
    todo<FilaProducto>('productos', '*', 'codigo'),
    todo<FilaMovimiento>('movimientos_inventario', '*', 'fecha'),
    todo<FilaProforma>('proformas', '*, proforma_items(*)', 'fecha'),
    todo<FilaCotizacion>('cotizaciones', '*', 'fecha'),
    todo<FilaVenta>('ventas', '*, venta_items(*), pagos(*)', 'fecha'),
    todo<FilaAuditoria>('auditoria', '*', 'id', false, 2000),
    recordatoriosAbiertos(),
  ])

  return {
    version: DB_VERSION,
    empresa: { id: emp.id, codigo: emp.codigo, razonSocial: emp.razon_social, nombreComercial: emp.nombre_comercial, ruc: emp.ruc, direccion: emp.direccion, telefono: emp.telefono, plan: emp.plan },
    usuarios: perfiles.map((u): Usuario => ({ id: u.id, nombre: u.nombre, email: u.email, password: '', rol: u.rol, activo: u.activo, creadoEn: u.creado_en })),
    invitaciones: invitaciones.map((i): Invitacion => ({ id: i.id, email: i.email, nombre: i.nombre, rol: i.rol, creadoEn: i.creado_en })),
    clientes: clientes.map((c): Cliente => ({
      id: c.id, tipoDoc: c.tipo_doc, numDoc: c.num_doc, nombre: c.nombre, telefono: c.telefono, email: c.email,
      direccion: c.direccion, distrito: c.distrito, notas: c.notas, creadoEn: c.creado_en,
    })),
    productos: productos.map((p): Producto => ({
      id: p.id, codigo: p.codigo, nombre: p.nombre, categoria: p.categoria, descripcion: p.descripcion, medidas: p.medidas,
      color: p.color, precio: Number(p.precio), stock: p.stock, stockMinimo: p.stock_minimo, activo: p.activo,
      imagen: p.imagen_url || undefined,
    })),
    movimientos: movimientos.map((m): MovimientoInventario => ({
      id: m.id, fecha: m.fecha, productoId: m.producto_id, tipo: m.tipo, cantidad: m.cantidad, stockResultante: m.stock_resultante,
      motivo: m.motivo, usuarioId: m.usuario_id ?? '', referencia: m.referencia ?? undefined,
    })),
    proformas: proformas.map((p): Proforma => ({
      id: p.id, numero: p.numero, fecha: p.fecha, clienteId: p.cliente_id, vendedorId: p.vendedor_id, canal: p.canal,
      items: p.proforma_items.map(item), descuento: Number(p.descuento), validezDias: p.validez_dias, notas: p.notas,
      estado: p.estado, ventaId: p.venta_id ?? undefined,
    })),
    cotizaciones: cotizaciones.map((c): Cotizacion => ({
      id: c.id, numero: c.numero, fecha: c.fecha, clienteId: c.cliente_id, vendedorId: c.vendedor_id, canal: c.canal,
      tipoMueble: c.tipo_mueble, descripcion: c.descripcion, ancho: Number(c.ancho), alto: Number(c.alto), profundidad: Number(c.profundidad),
      material: c.material, color: c.color, especificaciones: c.especificaciones, precioAcordado: Number(c.precio_acordado),
      plazoEntregaDias: c.plazo_entrega_dias, estado: c.estado, ventaId: c.venta_id ?? undefined,
    })),
    ventas: ventas.map((v): Venta => ({
      id: v.id, numero: v.numero, fecha: v.fecha, fechaConfirmacion: v.fecha_confirmacion ?? undefined, clienteId: v.cliente_id,
      vendedorId: v.vendedor_id, canal: v.canal, origen: v.origen, proformaId: v.proforma_id ?? undefined,
      cotizacionId: v.cotizacion_id ?? undefined, items: v.venta_items.map(item), descuento: Number(v.descuento), total: Number(v.total),
      destino: v.destino, direccionEntrega: v.direccion_entrega, estado: v.estado, stockDescontado: v.stock_descontado,
      comprobanteSunat: v.comprobante_sunat, notas: v.notas,
      pagos: [...v.pagos].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((p) => ({
        id: p.id, fecha: p.fecha, monto: Number(p.monto), metodo: p.metodo, tipo: p.tipo, nroOperacion: p.nro_operacion,
        estado: p.estado, registradoPor: p.registrado_por, validadoPor: p.validado_por ?? undefined, observacion: p.observacion || undefined,
      })),
    })),
    auditoria: auditoria.map((a): RegistroAuditoria => ({
      id: String(a.id), fecha: a.fecha, usuarioId: a.usuario_id ?? '', accion: a.accion, modulo: a.modulo, detalle: a.detalle,
    })),
    recordatorios,
    seq: { venta: 0, proforma: 0, cotizacion: 0, producto: 0 },
  }
}

// ---------------------------------------------------------------- autenticación
export async function usuarioSesion(): Promise<string | null> {
  const { data } = await sb().auth.getSession()
  return data.session?.user.id ?? null
}

export async function iniciarSesion(codigoEmpresa: string, email: string, password: string): Promise<string | null> {
  const { error: e } = await sb().auth.signInWithPassword({ email: email.trim(), password })
  if (e) {
    if (e.code === 'invalid_credentials') return 'Correo o contraseña incorrectos.'
    if (e.code === 'email_not_confirmed') return 'Confirma tu correo con el enlace que te enviamos antes de ingresar.'
    return e.message
  }
  const { data: emp } = await sb().from('empresas').select('codigo').maybeSingle<{ codigo: string }>()
  if (!emp) {
    await sb().auth.signOut()
    return 'Tu usuario está desactivado o no pertenece a ninguna empresa. Consulta con el administrador.'
  }
  if (emp.codigo !== codigoEmpresa.trim().toLowerCase()) {
    await sb().auth.signOut()
    return 'El código de empresa no corresponde a tu usuario.'
  }
  await sb().rpc('registrar_inicio_sesion')
  return null
}

/** Alta de un usuario invitado: crea su cuenta en Supabase Auth con la contraseña que elija. */
export async function crearCuentaInvitada(email: string, password: string): Promise<{ error?: string; confirmar?: boolean }> {
  if (password.length < 6) return { error: 'La contraseña debe tener al menos 6 caracteres.' }
  const { data, error: e } = await sb().auth.signUp({ email: email.trim(), password })
  if (e) {
    if (e.message.includes('invitación') || e.code === 'unexpected_failure') return { error: 'Ese correo no tiene una invitación vigente. Pide al administrador que te invite.' }
    if (e.code === 'user_already_exists') return { error: 'Ese correo ya tiene una cuenta. Inicia sesión.' }
    return { error: e.message }
  }
  return { confirmar: !data.session }
}

export async function cerrarSesion() {
  await sb().auth.signOut()
}

// ---------------------------------------------------------------- acciones (escrituras)
interface Contexto { db: Database; ctx: Ctx }

/**
 * Antes de cada escritura se ejecuta el servicio local sobre una copia de los datos para dar
 * los mismos mensajes de validación que en el modo demo; la base vuelve a validar todo.
 */
export function accionesRemotas(contexto: () => Contexto, recargar: () => Promise<void>): Acciones {
  const validar = <T>(fn: (db: Database, ctx: Ctx) => Resultado<T>) => { const { db, ctx } = contexto(); fn(db, ctx) }
  const empresaId = () => contexto().db.empresa.id
  const rpc = async <T = unknown>(nombre: string, args: Record<string, unknown>) => {
    const { data, error: e } = await sb().rpc(nombre, args)
    error(e)
    return data as T
  }
  const items = (xs: { productoId: string; cantidad: number; precioUnit: number }[]) =>
    xs.map((i) => ({ producto_id: i.productoId, cantidad: i.cantidad, precio_unit: i.precioUnit }))
  const actualizar = async (tabla: string, id: string, cambios: Record<string, unknown>) => {
    const { error: e, count } = await sb().from(tabla).update(cambios, { count: 'exact' }).eq('id', id)
    error(e)
    if (count === 0) throw new ReglaNegocioError('No tienes permisos para modificar este registro.')
  }
  const insertar = async (tabla: string, fila: Record<string, unknown>) => {
    const { data, error: e } = await sb().from(tabla).insert(fila).select('id').single<{ id: string }>()
    error(e)
    return data!.id
  }
  const luego = async <T>(p: Promise<T>) => { const r = await p; await recargar(); return r }

  return {
    guardarCliente: (x) => {
      validar((d, c) => guardarCliente(d, c, x))
      const fila = {
        tipo_doc: x.tipoDoc, num_doc: x.numDoc.trim(), nombre: x.nombre.trim(), telefono: x.telefono, email: x.email,
        direccion: x.direccion, distrito: x.distrito, notas: x.notas,
      }
      return luego(x.id ? actualizar('clientes', x.id, fila).then(() => x.id!) : insertar('clientes', { ...fila, empresa_id: empresaId() }))
    },

    guardarProducto: (x) => {
      validar((d, c) => guardarProducto(d, c, x))
      const fila = {
        nombre: x.nombre.trim(), categoria: x.categoria.trim(), descripcion: x.descripcion, medidas: x.medidas,
        color: x.color, precio: x.precio, stock_minimo: x.stockMinimo, activo: x.activo,
        // La foto solo se envía si se tocó (así funciona aunque aún no se haya ejecutado 05_imagenes_productos.sql)
        ...(x.imagen !== undefined ? { imagen_url: x.imagen } : {}),
      }
      if (x.id) {
        const anterior = contexto().db.productos.find((p) => p.id === x.id)?.imagen
        return luego(actualizar('productos', x.id, fila).then(async () => {
          if (anterior && x.imagen !== undefined && anterior !== x.imagen) await borrarFoto(anterior)
          return x.id!
        }))
      }
      return luego((async () => {
        const id = await insertar('productos', { ...fila, empresa_id: empresaId() })
        const inicial = Math.max(0, Math.floor(x.stockInicial ?? 0))
        if (inicial > 0) await rpc('ajustar_stock', { p_producto_id: id, p_tipo: 'ENTRADA', p_cantidad: inicial, p_motivo: 'Stock inicial del producto' })
        return id
      })())
    },

    cambiarEstadoProducto: (id) => {
      validar((d, c) => cambiarEstadoProducto(d, c, id))
      const p = contexto().db.productos.find((x) => x.id === id)!
      return luego(actualizar('productos', id, { activo: !p.activo }))
    },

    ajustarStock: (x) => {
      validar((d, c) => ajustarStock(d, c, x))
      return luego(rpc('ajustar_stock', { p_producto_id: x.productoId, p_tipo: x.tipo, p_cantidad: x.cantidad, p_motivo: x.motivo.trim() }).then(() => undefined))
    },

    subirImagenProducto: async (foto) => {
      exigir(contexto().ctx, 'productos.gestionar')
      const ruta = `${empresaId()}/${crypto.randomUUID()}.jpg`
      const { error: e } = await sb().storage.from(BUCKET_FOTOS).upload(ruta, foto, { contentType: 'image/jpeg', cacheControl: '31536000' })
      if (e) {
        console.error(e)
        if (/bucket not found/i.test(e.message)) throw new ReglaNegocioError('Falta ejecutar supabase/05_imagenes_productos.sql en Supabase.')
        if (/row-level security|unauthorized/i.test(e.message)) throw new ReglaNegocioError('Solo el administrador puede subir fotos de productos.')
        throw new ReglaNegocioError(`No se pudo subir la foto: ${e.message}`)
      }
      return sb().storage.from(BUCKET_FOTOS).getPublicUrl(ruta).data.publicUrl
    },

    reponerStock: (x) => {
      validar((d, c) => reponerStock(d, c, x))
      return luego(rpc('reponer_stock', { p_producto_id: x.productoId, p_cantidad: x.cantidad, p_motivo: x.motivo.trim() }).then(() => undefined))
    },

    crearProforma: (x) => {
      validar((d, c) => crearProforma(d, c, x))
      return luego(rpc<string>('crear_proforma', {
        p_cliente_id: x.clienteId, p_canal: x.canal, p_items: items(x.items), p_descuento: x.descuento,
        p_validez_dias: x.validezDias, p_notas: x.notas,
      }))
    },

    anularProforma: (id) => {
      validar((d, c) => anularProforma(d, c, id))
      return luego(actualizar('proformas', id, { estado: 'ANULADA' }))
    },

    guardarCotizacion: (x) => {
      validar((d, c) => guardarCotizacion(d, c, x))
      const fila = {
        cliente_id: x.clienteId, canal: x.canal, tipo_mueble: x.tipoMueble.trim(), descripcion: x.descripcion,
        ancho: x.ancho, alto: x.alto, profundidad: x.profundidad, material: x.material.trim(), color: x.color,
        especificaciones: x.especificaciones, precio_acordado: x.precioAcordado, plazo_entrega_dias: x.plazoEntregaDias,
      }
      return luego(x.id ? actualizar('cotizaciones', x.id, fila).then(() => x.id!) : insertar('cotizaciones', { ...fila, empresa_id: empresaId() }))
    },

    cambiarEstadoCotizacion: (id, estado) => {
      validar((d, c) => cambiarEstadoCotizacion(d, c, id, estado))
      return luego(actualizar('cotizaciones', id, { estado }))
    },

    registrarVenta: (x) => {
      validar((d, c) => registrarVenta(d, c, { ...x, items: [...x.items] }))
      return luego(rpc<string>('registrar_venta', {
        p_cliente_id: x.clienteId, p_canal: x.canal, p_origen: x.origen,
        p_items: x.origen === 'COTIZACION' ? [] : items(x.items), p_descuento: x.descuento, p_destino: x.destino,
        p_direccion_entrega: x.direccionEntrega, p_comprobante_sunat: x.comprobanteSunat, p_notas: x.notas,
        p_proforma_id: x.proformaId ?? null, p_cotizacion_id: x.cotizacionId ?? null,
        p_pago: x.pago ? { monto: x.pago.monto, metodo: x.pago.metodo, nro_operacion: x.pago.nroOperacion, observacion: x.pago.observacion ?? '' } : null,
      }))
    },

    registrarPago: (ventaId, x) => {
      validar((d, c) => registrarPago(d, c, ventaId, x))
      return luego(rpc('registrar_pago', {
        p_venta_id: ventaId, p_monto: x.monto, p_metodo: x.metodo, p_nro_operacion: x.nroOperacion,
        p_observacion: x.observacion ?? '', p_contra_entrega: !!x.contraEntrega,
      }).then(() => undefined))
    },

    validarPago: (ventaId, pagoId, aprobar, observacion = '') => {
      validar((d, c) => {
        // La confirmación (y el control de stock) la decide la base de datos
        const r = validarPago(d, c, ventaId, pagoId, false, observacion)
        return r
      })
      return luego(rpc<boolean>('validar_pago', { p_pago_id: pagoId, p_aprobar: aprobar, p_observacion: observacion }).then((confirmada) => ({ confirmada })))
    },

    anularVenta: (ventaId, motivo) => {
      validar((d, c) => anularVenta(d, c, ventaId, motivo))
      return luego(rpc('anular_venta', { p_venta_id: ventaId, p_motivo: motivo.trim() }).then(() => undefined))
    },

    actualizarComprobante: (ventaId, comprobante) => {
      validar((d, c) => actualizarComprobante(d, c, ventaId, comprobante))
      return luego(actualizar('ventas', ventaId, { comprobante_sunat: comprobante.trim() }))
    },

    guardarUsuario: (x) => {
      const { db } = contexto()
      if (x.id) {
        validar((d, c) => guardarUsuario(d, c, { ...x, password: undefined }))
        return luego(actualizar('perfiles', x.id, { nombre: x.nombre.trim(), rol: x.rol, activo: x.activo }).then(() => x.id!))
      }
      // Usuario nuevo: se registra una invitación; la persona crea su contraseña al registrarse
      validar((d, c) => guardarUsuario(d, c, { ...x, activo: false, password: 'invitacion' }))
      const limite = PLANES_DETALLE[db.empresa.plan].usuarios
      if (usuariosActivos(db) + (db.invitaciones?.length ?? 0) >= limite) {
        throw new ReglaNegocioError(`El plan ${PLANES[db.empresa.plan]} permite hasta ${limite} usuarios (incluye invitaciones pendientes).`)
      }
      if (db.invitaciones?.some((i) => i.email.toLowerCase() === x.email.trim().toLowerCase())) {
        throw new ReglaNegocioError('Ese correo ya tiene una invitación pendiente.')
      }
      return luego(insertar('invitaciones', { empresa_id: empresaId(), email: x.email.trim().toLowerCase(), nombre: x.nombre.trim(), rol: x.rol }))
    },

    cancelarInvitacion: (id) => luego((async () => {
      const { error: e } = await sb().from('invitaciones').delete().eq('id', id)
      error(e)
    })()),

    atenderRecordatorio: (id) => luego(rpc('atender_recordatorio', { p_id: id }).then(() => undefined)),

    cambiarPlan: (plan) => {
      validar((d, c) => cambiarPlan(d, c, plan))
      return luego(rpc('cambiar_plan', { p_plan: plan }).then(() => undefined))
    },
  }
}

/** Envía el correo para restablecer la contraseña (vuelve a esta misma página). */
export async function enviarRecuperacion(email: string): Promise<string | null> {
  const { error: e } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname })
  return e ? e.message : null
}

export async function cambiarContrasena(password: string): Promise<string | null> {
  if (password.length < 6) return 'La contraseña debe tener al menos 6 caracteres.'
  const { error: e } = await sb().auth.updateUser({ password })
  return e ? e.message : null
}
