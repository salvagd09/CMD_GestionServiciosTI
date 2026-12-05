// Módulo: Usuarios y roles · Suscripción de la empresa
import { PLANES, ROLES, uid } from '../core/format'
import { PLANES_DETALLE } from '../core/permissions'
import type { Database, PlanId, Usuario } from '../core/types'
import { ahora, clonar, exigir, validar, type Ctx, type Resultado } from './common'

export type UsuarioInput = Omit<Usuario, 'id' | 'creadoEn' | 'password'> & { id?: string; password?: string }

export const usuariosActivos = (db: Database) => db.usuarios.filter((u) => u.activo).length

export function guardarUsuario(db: Database, ctx: Ctx, input: UsuarioInput): Resultado<string> {
  exigir(ctx, 'usuarios.gestionar')
  validar(input.nombre.trim().length >= 3, 'Ingresa el nombre completo.')
  validar(/^\S+@\S+\.\S+$/.test(input.email), 'El correo electrónico no es válido.')
  validar(!db.usuarios.some((u) => u.email.toLowerCase() === input.email.toLowerCase() && u.id !== input.id), 'Ya existe un usuario con ese correo.')
  const limite = PLANES_DETALLE[db.empresa.plan].usuarios
  const d = clonar(db)
  if (input.id) {
    const u = d.usuarios.find((x) => x.id === input.id)
    validar(u, 'Usuario no encontrado.')
    if (u.id === ctx.user.id) {
      validar(input.rol === 'ADMIN', 'No puedes quitarte el rol de administrador.')
      validar(input.activo, 'No puedes desactivar tu propia cuenta.')
    }
    if (!u.activo && input.activo) validar(usuariosActivos(db) < limite, `El plan ${PLANES[db.empresa.plan]} permite hasta ${limite} usuarios activos.`)
    Object.assign(u, { nombre: input.nombre.trim(), email: input.email.trim(), rol: input.rol, activo: input.activo })
    if (input.password) {
      validar(input.password.length >= 6, 'La contraseña debe tener al menos 6 caracteres.')
      u.password = input.password
    }
    return { db: d, data: u.id, log: { accion: 'Actualizar usuario', modulo: 'Usuarios y roles', detalle: `${u.nombre} · ${ROLES[u.rol]} · ${u.activo ? 'activo' : 'inactivo'}` } }
  }
  validar(!input.activo || usuariosActivos(db) < limite, `El plan ${PLANES[db.empresa.plan]} permite hasta ${limite} usuarios activos. Desactiva uno o mejora tu plan.`)
  validar(input.password && input.password.length >= 6, 'La contraseña temporal debe tener al menos 6 caracteres.')
  const u: Usuario = { id: uid(), nombre: input.nombre.trim(), email: input.email.trim(), password: input.password, rol: input.rol, activo: input.activo, creadoEn: ahora() }
  d.usuarios.push(u)
  return { db: d, data: u.id, log: { accion: 'Crear usuario', modulo: 'Usuarios y roles', detalle: `${u.nombre} · ${ROLES[u.rol]}` } }
}

export function cambiarPlan(db: Database, ctx: Ctx, plan: PlanId): Resultado {
  exigir(ctx, 'empresa.configurar')
  validar(PLANES_DETALLE[plan].disponible, 'El plan Multisede es una ampliación futura y aún no está disponible.')
  validar(usuariosActivos(db) <= PLANES_DETALLE[plan].usuarios, `Tienes ${usuariosActivos(db)} usuarios activos; el plan ${PLANES[plan]} permite ${PLANES_DETALLE[plan].usuarios}.`)
  const d = clonar(db)
  const anterior = d.empresa.plan
  d.empresa.plan = plan
  return { db: d, log: { accion: 'Cambiar plan de suscripción', modulo: 'Suscripción', detalle: `${PLANES[anterior]} → ${PLANES[plan]}` } }
}
