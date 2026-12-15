import { useState } from 'react'
import { InputContrasena } from '../../components/CampoContrasena'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Aviso, Badge, Campo, Modal, Tabla, TituloPagina } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { fecha, PLANES, ROLES } from '../../core/format'
import { PERMISOS_POR_ROL, PLANES_DETALLE } from '../../core/permissions'
import type { Rol, Usuario } from '../../core/types'
import { usuariosActivos, type UsuarioInput } from '../../services/usuarios'

const DESCRIPCION_PERMISO: Record<string, string> = {
  'dashboard.ver': 'Ver panel de inicio', 'clientes.ver': 'Consultar clientes e historial', 'clientes.editar': 'Registrar / actualizar clientes',
  'inventario.reponer': 'Registrar reposición de stock', 'catalogo.ver': 'Consultar catálogo y stock', 'productos.gestionar': 'Gestionar productos', 'inventario.gestionar': 'Gestionar inventario',
  'ventas.registrar': 'Registrar ventas y solicitudes web', 'ventas.supervisar': 'Supervisar y anular ventas', 'pagos.validar': 'Registrar y validar abonos',
  'proformas.generar': 'Generar proformas', 'cotizaciones.generar': 'Generar cotizaciones a medida', 'reportes.ver': 'Consultar reportes',
  'usuarios.gestionar': 'Gestionar usuarios y roles', 'auditoria.ver': 'Ver auditoría', 'empresa.configurar': 'Configurar empresa y suscripción',
}

export default function Usuarios() {
  const { db, user, modo, ejecutar } = useApp()
  const [editar, setEditar] = useState<Usuario | 'nuevo' | null>(null)
  const limite = PLANES_DETALLE[db.empresa.plan].usuarios
  const invitaciones = db.invitaciones ?? []
  // Las invitaciones pendientes ocupan un cupo del plan
  const activos = usuariosActivos(db) + invitaciones.length

  return (
    <>
      <Migas items={[{ etiqueta: 'Usuarios y roles' }]} />
      <TituloPagina titulo="Usuarios y roles" sub={`Plan ${PLANES[db.empresa.plan]}: ${activos} de ${limite} usuarios activos.`}
        acciones={<button className="btn" onClick={() => setEditar('nuevo')} disabled={activos >= limite}><Icon name="plus" size={15} /> Nuevo usuario</button>} />
      {activos >= limite && <Aviso tono="warn" titulo="Alcanzaste el límite de usuarios de tu plan">Desactiva un usuario o cambia a un plan superior desde Empresa y suscripción.</Aviso>}

      <Tabla filas={db.usuarios} clave={(u) => u.id} etiqueta="usuarios"
        columnas={[
          { titulo: 'Nombre', celda: (u) => <><b>{u.nombre}</b>{u.id === user!.id && <span className="texto-sec"> (tú)</span>}</> },
          { titulo: 'Correo', celda: (u) => u.email },
          { titulo: 'Rol', celda: (u) => <Badge tono={u.rol === 'ADMIN' ? 'err' : 'info'}>{ROLES[u.rol]}</Badge> },
          { titulo: 'Estado', celda: (u) => (u.activo ? <Badge tono="ok">Activo</Badge> : <Badge tono="gris">Inactivo</Badge>) },
          { titulo: 'Ventas registradas', clase: 'num', celda: (u) => db.ventas.filter((v) => v.vendedorId === u.id).length },
          { titulo: 'Creado', celda: (u) => fecha(u.creadoEn) },
          { titulo: '', clase: 'acc', celda: (u) => <button className="btn-ico" onClick={() => setEditar(u)} aria-label="Editar"><Icon name="edit" size={15} /></button> },
        ]} />

      {modo === 'supabase' && invitaciones.length > 0 && (
        <section className="caja mt">
          <div className="caja-titulo chico">Invitaciones pendientes</div>
          <p className="texto-sec" style={{ marginTop: 0 }}>La persona debe entrar a la pantalla de inicio de sesión, elegir «Crear mi cuenta» y registrarse con este correo.</p>
          <Tabla filas={invitaciones} clave={(i) => i.id} etiqueta="invitaciones"
            columnas={[
              { titulo: 'Nombre', celda: (i) => <b>{i.nombre}</b> },
              { titulo: 'Correo', celda: (i) => i.email },
              { titulo: 'Rol', celda: (i) => <Badge tono={i.rol === 'ADMIN' ? 'err' : 'info'}>{ROLES[i.rol]}</Badge> },
              { titulo: 'Invitado', celda: (i) => fecha(i.creadoEn) },
              { titulo: '', clase: 'acc', celda: (i) => <button className="btn-ico" aria-label="Cancelar invitación" title="Cancelar invitación"
                onClick={() => confirm(`¿Cancelar la invitación de ${i.email}?`) && ejecutar((a) => a.cancelarInvitacion(i.id), 'Invitación cancelada.')}><Icon name="x" size={15} /></button> },
            ]} />
        </section>
      )}

      <div className="grid grid-2 mt">
        {(Object.keys(PERMISOS_POR_ROL) as Rol[]).map((r) => (
          <section key={r} className="caja">
            <div className="caja-titulo chico">Permisos: {ROLES[r]}</div>
            <ul className="lista-num">
              {PERMISOS_POR_ROL[r].map((p, i) => <li key={p} className="fila" style={{ gap: 12 }}><span className="num" style={{ width: 30, height: 30, fontSize: 12 }}>{i + 1}</span>{DESCRIPCION_PERMISO[p]}</li>)}
            </ul>
          </section>
        ))}
      </div>
      {editar && <UsuarioModal usuario={editar === 'nuevo' ? undefined : editar} onClose={() => setEditar(null)} />}
    </>
  )
}

function UsuarioModal({ usuario, onClose }: { usuario?: Usuario; onClose: () => void }) {
  const { ejecutar, modo } = useApp()
  const enLinea = modo === 'supabase'
  const [f, setF] = useState<UsuarioInput>(usuario ? { ...usuario, password: '' } : { nombre: '', email: '', rol: 'VENDEDOR', activo: true, password: '' })
  const set = <K extends keyof UsuarioInput>(k: K, v: UsuarioInput[K]) => setF((x) => ({ ...x, [k]: v }))
  const guardar = async () => {
    const ok = await ejecutar((a) => a.guardarUsuario(f), usuario ? 'Usuario actualizado.' : enLinea ? 'Invitación registrada.' : 'Usuario creado.')
    if (ok) onClose()
  }
  return (
    <Modal titulo={usuario ? 'Editar usuario' : enLinea ? 'Invitar usuario' : 'Nuevo usuario'} onClose={onClose}
      pie={<><button className="btn borde" onClick={onClose}>Cancelar</button><button className="btn" onClick={guardar}>Guardar</button></>}>
      <div className="form-grid">
        <Campo label="Nombre completo" req className="full"><input className="input" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} /></Campo>
        <Campo label="Correo (usuario de acceso)" req><input className="input" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} disabled={enLinea && !!usuario} /></Campo>
        <Campo label="Rol" req>
          <select className="select" value={f.rol} onChange={(e) => set('rol', e.target.value as Rol)}>
            <option value="VENDEDOR">Vendedor</option><option value="ADMIN">Administrador</option>
          </select>
        </Campo>
        {!enLinea && <Campo label={usuario ? 'Nueva contraseña' : 'Contraseña temporal'} req={!usuario} ayuda={usuario ? 'Déjalo vacío para mantener la actual.' : 'Mínimo 6 caracteres. El usuario debería cambiarla al ingresar.'}>
          <InputContrasena value={f.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" />
        </Campo>}
        {(!enLinea || usuario) && <label className="check" style={{ alignSelf: 'end', paddingBottom: 10 }}><input type="checkbox" checked={f.activo} onChange={(e) => set('activo', e.target.checked)} /> Usuario activo</label>}
      </div>
      {enLinea && !usuario && <Aviso titulo="Se registrará una invitación">La persona crea su propia contraseña desde la pantalla de inicio de sesión («Crear mi cuenta») usando este correo. Mientras esté pendiente, la invitación ocupa un cupo del plan.</Aviso>}
      {enLinea && usuario && <p className="texto-sec">El correo de acceso no se puede cambiar. Para restablecer la contraseña, la persona usa «¿Olvidaste tu contraseña?» en la pantalla de inicio de sesión.</p>}
    </Modal>
  )
}
