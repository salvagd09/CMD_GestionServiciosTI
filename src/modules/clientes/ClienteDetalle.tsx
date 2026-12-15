import { useState } from 'react'
import { CobroBadge, EstadoCotizacionBadge, EstadoProformaBadge, EstadoVentaBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Caja, CanalTag, Kpi, Segmentado, Tabla, TituloPagina, Vacio } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { fecha, soles } from '../../core/format'
import { Link } from '../../core/router'
import { historialCliente } from '../../services/clientes'
import { estadoProforma, totalProforma } from '../../services/documentos'
import { saldo } from '../../services/ventas'
import { ClienteFormModal } from './ClienteForm'

export default function ClienteDetalle({ id }: { id: string }) {
  const { db, puede } = useApp()
  const n = nombreDe(db)
  const [tab, setTab] = useState<'ventas' | 'proformas' | 'cotizaciones'>('ventas')
  const [editar, setEditar] = useState(false)
  const c = db.clientes.find((x) => x.id === id)
  if (!c) return <Vacio texto="El cliente no existe." />
  const h = historialCliente(db, id)
  const efectivas = h.ventas.filter((v) => v.estado === 'CONFIRMADA')
  const total = efectivas.reduce((s, v) => s + v.total, 0)
  const deuda = efectivas.reduce((s, v) => s + Math.max(0, saldo(v)), 0)

  return (
    <>
      <Migas items={[{ etiqueta: 'Clientes', to: '/clientes' }, { etiqueta: c.nombre }]} />
      <TituloPagina titulo={c.nombre} sub={`${c.tipoDoc} ${c.numDoc} · Cliente desde ${fecha(c.creadoEn)}`}
        acciones={<>
          {puede('clientes.editar') && <button className="btn borde hover-rojo" onClick={() => setEditar(true)}><Icon name="edit" size={15} /> Editar</button>}
          {puede('cotizaciones.generar') && <Link className="btn borde" to={`/cotizaciones/nueva?cliente=${c.id}`}><Icon name="ruler" size={15} /> Cotización</Link>}
          {puede('proformas.generar') && <Link className="btn borde" to={`/proformas/nueva?cliente=${c.id}`}><Icon name="file" size={15} /> Proforma</Link>}
          {puede('ventas.registrar') && <Link className="btn" to={`/ventas/nueva?cliente=${c.id}`}><Icon name="plus" size={15} /> Venta</Link>}
        </>} />

      <div className="con-lateral">
        <aside>
          <Caja titulo="Datos de contacto" chico>
            <dl className="dl" style={{ gridTemplateColumns: '1fr' }}>
              <dt>Teléfono / WhatsApp</dt><dd>{c.telefono}</dd>
              <dt>Correo</dt><dd>{c.email || '—'}</dd>
              <dt>Dirección</dt><dd>{c.direccion || '—'}</dd>
              <dt>Distrito / ciudad</dt><dd>{c.distrito || '—'}</dd>
              {c.notas && <><dt>Notas</dt><dd>{c.notas}</dd></>}
            </dl>
          </Caja>
        </aside>
        <div>
          <div className="grid grid-4 mb">
            <Kpi etiqueta="Compras" valor={efectivas.length} />
            <Kpi etiqueta="Monto acumulado" tono="celeste" valor={soles(total)} />
            <Kpi etiqueta="Saldo pendiente" tono="rojo" valor={soles(deuda)} />
            <Kpi etiqueta="Proformas / cotizaciones" tono="gris" valor={`${h.proformas.length} / ${h.cotizaciones.length}`} />
          </div>
          <Segmentado valor={tab} onChange={setTab} opciones={[
            { id: 'ventas', etiqueta: `Compras (${h.ventas.length})` },
            { id: 'proformas', etiqueta: `Proformas (${h.proformas.length})` },
            { id: 'cotizaciones', etiqueta: `Cotizaciones a medida (${h.cotizaciones.length})` },
          ]} />
          {tab === 'ventas' && (
            <Tabla filas={h.ventas} clave={(v) => v.id} etiqueta="ventas" vacio="El cliente aún no tiene compras."
              columnas={[
                { titulo: 'N.°', celda: (v) => <Link to={`/ventas/${v.id}`}><b>{v.numero}</b></Link> },
                { titulo: 'Fecha', celda: (v) => fecha(v.fecha) },
                { titulo: 'Detalle', celda: (v) => v.cotizacionId ? db.cotizaciones.find((x) => x.id === v.cotizacionId)?.tipoMueble + ' (a medida)' : v.items.map((i) => `${i.cantidad}× ${n.producto(i.productoId)}`).join(', ') },
                { titulo: 'Canal', celda: (v) => <CanalTag canal={v.canal} /> },
                { titulo: 'Vendedor', celda: (v) => n.usuario(v.vendedorId) },
                { titulo: 'Estado', celda: (v) => <EstadoVentaBadge v={v} /> },
                { titulo: 'Cobro', celda: (v) => <CobroBadge v={v} /> },
                { titulo: 'Total', clase: 'num', celda: (v) => <b>{soles(v.total)}</b> },
              ]} />
          )}
          {tab === 'proformas' && (
            <Tabla filas={h.proformas} clave={(p) => p.id} etiqueta="proformas" vacio="Sin proformas."
              columnas={[
                { titulo: 'N.°', celda: (p) => <Link to={`/proformas/${p.id}`}><b>{p.numero}</b></Link> },
                { titulo: 'Fecha', celda: (p) => fecha(p.fecha) },
                { titulo: 'Productos', celda: (p) => p.items.map((i) => `${i.cantidad}× ${n.producto(i.productoId)}`).join(', ') },
                { titulo: 'Estado', celda: (p) => <EstadoProformaBadge e={estadoProforma(p)} /> },
                { titulo: 'Total', clase: 'num', celda: (p) => <b>{soles(totalProforma(p))}</b> },
              ]} />
          )}
          {tab === 'cotizaciones' && (
            <Tabla filas={h.cotizaciones} clave={(x) => x.id} etiqueta="cotizaciones" vacio="Sin cotizaciones a medida."
              columnas={[
                { titulo: 'N.°', celda: (x) => <Link to={`/cotizaciones/${x.id}`}><b>{x.numero}</b></Link> },
                { titulo: 'Fecha', celda: (x) => fecha(x.fecha) },
                { titulo: 'Mueble', celda: (x) => x.tipoMueble },
                { titulo: 'Medidas', celda: (x) => `${x.ancho}×${x.alto}×${x.profundidad} cm` },
                { titulo: 'Estado', celda: (x) => <EstadoCotizacionBadge e={x.estado} /> },
                { titulo: 'Precio', clase: 'num', celda: (x) => <b>{soles(x.precioAcordado)}</b> },
              ]} />
          )}
        </div>
      </div>
      {editar && <ClienteFormModal cliente={c} onClose={() => setEditar(false)} />}
    </>
  )
}
