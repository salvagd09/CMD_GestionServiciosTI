import { useMemo, useState } from 'react'
import { EstadoCotizacionBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { CanalTag, Campo, Tabla, TituloPagina } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { fecha, normalizar, soles } from '../../core/format'
import { Link } from '../../core/router'
import type { EstadoCotizacion } from '../../core/types'

export default function Cotizaciones() {
  const { db, user, puede } = useApp()
  const n = nombreDe(db)
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState<EstadoCotizacion | ''>('')
  const [mias, setMias] = useState(!puede('ventas.supervisar'))
  const filas = useMemo(() => {
    const t = normalizar(q.trim())
    return db.cotizaciones
      .filter((c) => (!estado || c.estado === estado) && (!mias || c.vendedorId === user!.id))
      .filter((c) => !t || normalizar(`${c.numero} ${c.tipoMueble} ${n.cliente(c.clienteId)}`).includes(t))
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [db, q, estado, mias, user, n])

  return (
    <>
      <Migas items={[{ etiqueta: 'Cotizaciones a medida' }]} />
      <TituloPagina titulo="Cotizaciones a medida" sub="Pedidos personalizados fuera de catálogo: medidas, especificaciones y precio acordado con el cliente."
        acciones={puede('cotizaciones.generar') && <Link className="btn" to="/cotizaciones/nueva"><Icon name="plus" size={15} /> Nueva cotización</Link>} />
      <div className="filtros">
        <Campo label="Buscar" className="crece"><div className="input-busqueda"><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N.°, mueble o cliente" /><Icon name="search" size={16} /></div></Campo>
        <Campo label="Estado">
          <select className="select" value={estado} onChange={(e) => setEstado(e.target.value as EstadoCotizacion | '')}>
            <option value="">Todos</option><option value="EN_EVALUACION">En evaluación</option><option value="ACEPTADA">Aceptada</option><option value="CONVERTIDA">Convertida</option><option value="RECHAZADA">Rechazada</option>
          </select>
        </Campo>
        {user!.rol === 'VENDEDOR' && <label className="check" style={{ paddingBottom: 10 }}><input type="checkbox" checked={mias} onChange={(e) => setMias(e.target.checked)} /> Solo mis cotizaciones</label>}
      </div>
      <Tabla filas={filas} clave={(c) => c.id} etiqueta="cotizaciones"
        columnas={[
          { titulo: 'N.°', celda: (c) => <Link to={`/cotizaciones/${c.id}`}><b>{c.numero}</b></Link> },
          { titulo: 'Fecha', celda: (c) => fecha(c.fecha) },
          { titulo: 'Cliente', celda: (c) => n.cliente(c.clienteId) },
          { titulo: 'Mueble', celda: (c) => <><b>{c.tipoMueble}</b><br /><small className="texto-sec">{c.ancho}×{c.alto}×{c.profundidad} cm · {c.color}</small></> },
          { titulo: 'Canal', celda: (c) => <CanalTag canal={c.canal} /> },
          { titulo: 'Vendedor', celda: (c) => n.usuario(c.vendedorId) },
          { titulo: 'Estado', celda: (c) => <EstadoCotizacionBadge e={c.estado} /> },
          { titulo: 'Precio acordado', clase: 'num', celda: (c) => <b>{soles(c.precioAcordado)}</b> },
          { titulo: '', clase: 'acc', celda: (c) => <Link className="btn-ico" to={`/cotizaciones/${c.id}`} aria-label="Ver"><Icon name="eye" size={15} /></Link> },
        ]} />
    </>
  )
}
