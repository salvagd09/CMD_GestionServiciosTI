import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Campo, Tabla, TituloPagina } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { fecha, normalizar, soles } from '../../core/format'
import { Link, navigate, useRoute } from '../../core/router'
import type { Cliente } from '../../core/types'
import { ClienteFormModal } from './ClienteForm'

export default function Clientes() {
  const { db, puede } = useApp()
  const { query } = useRoute()
  const [q, setQ] = useState('')
  const [nuevo, setNuevo] = useState(query.get('nuevo') === '1')
  const [editar, setEditar] = useState<Cliente | null>(null)

  const filas = useMemo(() => {
    const t = normalizar(q.trim())
    return db.clientes
      .filter((c) => !t || normalizar(`${c.nombre} ${c.numDoc} ${c.telefono} ${c.distrito} ${c.email}`).includes(t))
      .map((c) => {
        const vs = db.ventas.filter((v) => v.clienteId === c.id && v.estado === 'CONFIRMADA')
        const ultima = vs.reduce<string | null>((m, v) => (!m || v.fecha > m ? v.fecha : m), null)
        return { c, compras: vs.length, monto: vs.reduce((s, v) => s + v.total, 0), ultima }
      })
      .sort((a, b) => (b.ultima ?? '').localeCompare(a.ultima ?? ''))
  }, [db, q])

  return (
    <>
      <Migas items={[{ etiqueta: 'Clientes' }]} />
      <TituloPagina titulo="Clientes" sub="Base de datos unificada con el historial de compras, proformas y cotizaciones."
        acciones={puede('clientes.editar') && <button className="btn" onClick={() => setNuevo(true)}><Icon name="plus" size={15} /> Registrar cliente</button>} />
      <div className="filtros">
        <Campo label="Buscar cliente" className="crece">
          <div className="input-busqueda"><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, DNI/RUC, teléfono, distrito…" /><Icon name="search" size={16} /></div>
        </Campo>
      </div>
      <Tabla filas={filas} clave={(f) => f.c.id} etiqueta="clientes"
        columnas={[
          { titulo: 'Cliente', celda: ({ c }) => <Link to={`/clientes/${c.id}`}><b>{c.nombre}</b></Link> },
          { titulo: 'Documento', celda: ({ c }) => `${c.tipoDoc} ${c.numDoc}` },
          { titulo: 'Teléfono', celda: ({ c }) => c.telefono },
          { titulo: 'Distrito / ciudad', celda: ({ c }) => c.distrito || '—' },
          { titulo: 'Compras', clase: 'num', celda: (f) => f.compras },
          { titulo: 'Monto acumulado', clase: 'num', celda: (f) => soles(f.monto) },
          { titulo: 'Última compra', celda: (f) => (f.ultima ? fecha(f.ultima) : <span className="texto-sec">—</span>) },
          { titulo: '', clase: 'acc', celda: ({ c }) => (
            <span className="fila" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap', gap: 6 }}>
              {puede('clientes.editar') && <button className="btn borde chico hover-rojo" onClick={() => setEditar(c)} aria-label={`Editar a ${c.nombre}`}><Icon name="edit" size={14} /> Editar</button>}
              <Link className="btn-ico" to={`/clientes/${c.id}`} aria-label="Ver historial" title="Ver historial"><Icon name="eye" size={15} /></Link>
            </span>
          ) },
        ]} />
      {editar && <ClienteFormModal cliente={editar} onClose={() => setEditar(null)} />}
      {nuevo && <ClienteFormModal onClose={() => setNuevo(false)} onSaved={(id) => navigate(`/clientes/${id}`)} />}
    </>
  )
}
