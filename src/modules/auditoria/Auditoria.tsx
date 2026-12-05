import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Campo, Tabla, TituloPagina } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { fechaHora, normalizar } from '../../core/format'

export default function Auditoria() {
  const { db } = useApp()
  const n = nombreDe(db)
  const [q, setQ] = useState('')
  const [modulo, setModulo] = useState('')
  const [usuario, setUsuario] = useState('')
  const modulos = [...new Set(db.auditoria.map((a) => a.modulo))].sort()
  const filas = useMemo(() => {
    const t = normalizar(q.trim())
    return db.auditoria.filter((a) => (!modulo || a.modulo === modulo) && (!usuario || a.usuarioId === usuario) && (!t || normalizar(`${a.accion} ${a.detalle}`).includes(t)))
  }, [db.auditoria, q, modulo, usuario])

  return (
    <>
      <Migas items={[{ etiqueta: 'Auditoría' }]} />
      <TituloPagina titulo="Auditoría" sub="Control transversal: registro de las acciones realizadas por cada usuario en el sistema." />
      <div className="filtros">
        <Campo label="Buscar" className="crece"><div className="input-busqueda"><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Acción o detalle" /><Icon name="search" size={16} /></div></Campo>
        <Campo label="Módulo">
          <select className="select" value={modulo} onChange={(e) => setModulo(e.target.value)}><option value="">Todos</option>{modulos.map((m) => <option key={m}>{m}</option>)}</select>
        </Campo>
        <Campo label="Usuario">
          <select className="select" value={usuario} onChange={(e) => setUsuario(e.target.value)}><option value="">Todos</option>{db.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select>
        </Campo>
      </div>
      <Tabla filas={filas} clave={(a) => a.id} etiqueta="registros" porPagina={20}
        columnas={[
          { titulo: 'Fecha y hora', celda: (a) => fechaHora(a.fecha) },
          { titulo: 'Usuario', celda: (a) => n.usuario(a.usuarioId) },
          { titulo: 'Módulo', celda: (a) => a.modulo },
          { titulo: 'Acción', celda: (a) => <b>{a.accion}</b> },
          { titulo: 'Detalle', celda: (a) => a.detalle },
        ]} />
    </>
  )
}
