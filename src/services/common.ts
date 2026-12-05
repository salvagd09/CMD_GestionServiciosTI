// Capa de aplicación y negocio: utilidades compartidas por los módulos.
// Cada servicio es una función pura (db, contexto, datos) => nueva db + registro de auditoría.
// Al conectar un backend real, estas funciones se sustituyen por llamadas HTTPS/API.
import type { Database, Usuario } from '../core/types'
import { puede, type Permiso } from '../core/permissions'

export class ReglaNegocioError extends Error {}

export interface Ctx {
  user: Usuario
}

export interface Resultado<T = undefined> {
  db: Database
  log: { accion: string; modulo: string; detalle: string }
  data?: T
}

export const clonar = (db: Database): Database => structuredClone(db)

export function exigir(ctx: Ctx, permiso: Permiso) {
  if (!puede(ctx.user.rol, permiso)) throw new ReglaNegocioError('No tienes permisos para realizar esta acción.')
}

export function validar(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new ReglaNegocioError(msg)
}

export const ahora = () => new Date().toISOString()
