// Módulo: Clientes (historial unificado de compras, proformas y cotizaciones)
import { uid } from '../core/format'
import type { Cliente, Database } from '../core/types'
import { ahora, clonar, exigir, validar, type Ctx, type Resultado } from './common'

export type ClienteInput = Omit<Cliente, 'id' | 'creadoEn'> & { id?: string }

export function guardarCliente(db: Database, ctx: Ctx, input: ClienteInput): Resultado<string> {
  exigir(ctx, 'clientes.editar')
  validar(input.nombre.trim().length >= 3, 'Ingresa el nombre o razón social del cliente.')
  const doc = input.numDoc.trim()
  if (input.tipoDoc === 'DNI') validar(/^\d{8}$/.test(doc), 'El DNI debe tener 8 dígitos.')
  if (input.tipoDoc === 'RUC') validar(/^(10|20)\d{9}$/.test(doc), 'El RUC debe tener 11 dígitos y empezar con 10 o 20.')
  if (input.tipoDoc === 'CE') validar(/^\w{6,12}$/.test(doc), 'El carné de extranjería no es válido.')
  validar(input.telefono.trim(), 'El teléfono de contacto es obligatorio.')
  if (input.email) validar(/^\S+@\S+\.\S+$/.test(input.email), 'El correo electrónico no es válido.')
  const dup = db.clientes.find((c) => c.numDoc === doc && c.id !== input.id)
  validar(!dup, `Ya existe un cliente con ese documento: ${dup?.nombre}.`)

  const d = clonar(db)
  if (input.id) {
    const c = d.clientes.find((x) => x.id === input.id)
    validar(c, 'Cliente no encontrado.')
    Object.assign(c, { ...input, numDoc: doc, id: c.id, creadoEn: c.creadoEn })
    return { db: d, data: c.id, log: { accion: 'Actualizar cliente', modulo: 'Clientes', detalle: `${c.nombre} (${c.tipoDoc} ${c.numDoc})` } }
  }
  const nuevo: Cliente = { ...input, numDoc: doc, nombre: input.nombre.trim(), id: uid(), creadoEn: ahora() }
  d.clientes.push(nuevo)
  return { db: d, data: nuevo.id, log: { accion: 'Registrar cliente', modulo: 'Clientes', detalle: `${nuevo.nombre} (${nuevo.tipoDoc} ${nuevo.numDoc})` } }
}

export function historialCliente(db: Database, clienteId: string) {
  return {
    ventas: db.ventas.filter((v) => v.clienteId === clienteId).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    proformas: db.proformas.filter((p) => p.clienteId === clienteId).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    cotizaciones: db.cotizaciones.filter((c) => c.clienteId === clienteId).sort((a, b) => b.fecha.localeCompare(a.fecha)),
  }
}
