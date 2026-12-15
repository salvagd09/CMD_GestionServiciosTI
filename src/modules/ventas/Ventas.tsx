import { useMemo, useState } from 'react'
import { CobroBadge, EstadoVentaBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { CanalTag, Campo, Kpi, Tabla, TituloPagina } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { CANALES, fecha, isoDate, normalizar, soles } from '../../core/format'
import { Link } from '../../core/router'
import type { Canal, EstadoVenta, Venta } from '../../core/types'
import { resumen } from '../../services/reportes'
import { saldo } from '../../services/ventas'
import { ComprobanteModal } from './ComprobanteModal'

export default function Ventas() {
  const { db, user, puede } = useApp()
  const n = nombreDe(db)
  const supervisa = puede('ventas.supervisar')
  const [q, setQ] = useState('')
  const [canal, setCanal] = useState<Canal | ''>('')
  const [estado, setEstado] = useState<EstadoVenta | ''>('')
  const [vendedor, setVendedor] = useState(supervisa ? '' : user!.id)
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [editar, setEditar] = useState<Venta | null>(null)

  const filas = useMemo(() => {
    const t = normalizar(q.trim())
    return db.ventas
      .filter((v) => (!canal || v.canal === canal) && (!estado || v.estado === estado) && (!vendedor || v.vendedorId === vendedor))
      .filter((v) => { const f = isoDate(new Date(v.fecha)); return (!desde || f >= desde) && (!hasta || f <= hasta) })
      .filter((v) => !t || normalizar(`${v.numero} ${n.cliente(v.clienteId)} ${v.comprobanteSunat}`).includes(t))
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [db, q, canal, estado, vendedor, desde, hasta, n])

  const confirmadas = filas.filter((v) => v.estado === 'CONFIRMADA')
  const r = resumen(confirmadas)

  return (
    <>
      <Migas items={[{ etiqueta: 'Ventas y pedidos' }]} />
      <TituloPagina titulo={supervisa ? 'Supervisión de ventas' : 'Ventas y pedidos'}
        sub="Cada operación registra el canal de origen y el vendedor responsable."
        acciones={puede('ventas.registrar') && <>
          <Link className="btn" to="/ventas/nueva"><Icon name="plus" size={15} /> Registrar venta</Link>
        </>} />

      <div className="grid grid-4 mb">
        <Kpi etiqueta="Ventas confirmadas" valor={r.cantidad} sub="según filtros" />
        <Kpi etiqueta="Monto vendido" tono="celeste" valor={soles(r.total)} sub={`ticket promedio ${soles(r.ticket)}`} />
        <Kpi etiqueta="Pendientes de abono" tono="rojo" valor={filas.filter((v) => v.estado === 'PENDIENTE').length} sub="pedidos web" />
        <Kpi etiqueta="Saldo por cobrar" tono="gris" valor={soles(confirmadas.reduce((s, v) => s + Math.max(0, saldo(v)), 0))} />
      </div>

      <div className="filtros">
        <Campo label="Buscar" className="crece">
          <div className="input-busqueda"><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N.° de venta, cliente o comprobante" /><Icon name="search" size={16} /></div>
        </Campo>
        <Campo label="Canal">
          <select className="select" value={canal} onChange={(e) => setCanal(e.target.value as Canal | '')}>
            <option value="">Todos los canales</option>
            {Object.entries(CANALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Campo>
        <Campo label="Estado">
          <select className="select" value={estado} onChange={(e) => setEstado(e.target.value as EstadoVenta | '')}>
            <option value="">Todos</option><option value="CONFIRMADA">Confirmada</option><option value="PENDIENTE">Pendiente de abono</option><option value="ANULADA">Anulada</option>
          </select>
        </Campo>
        <Campo label="Vendedor">
          <select className="select" value={vendedor} onChange={(e) => setVendedor(e.target.value)}>
            <option value="">Todos</option>
            {db.usuarios.filter((u) => u.rol === 'VENDEDOR').map((u) => <option key={u.id} value={u.id}>{u.nombre}{u.id === user!.id ? ' (yo)' : ''}</option>)}
          </select>
        </Campo>
        <Campo label="Desde"><input className="input" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Campo>
        <Campo label="Hasta"><input className="input" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Campo>
      </div>

      <Tabla filas={filas} clave={(v) => v.id} etiqueta="ventas"
        columnas={[
          { titulo: 'N.°', celda: (v) => <Link to={`/ventas/${v.id}`}><b style={{ whiteSpace: 'nowrap' }}>{v.numero}</b></Link> },
          { titulo: 'Fecha', celda: (v) => fecha(v.fecha) },
          { titulo: 'Cliente', celda: (v) => <Link to={`/clientes/${v.clienteId}`}>{n.cliente(v.clienteId)}</Link> },
          { titulo: 'Canal', celda: (v) => <CanalTag canal={v.canal} /> },
          { titulo: 'Tipo', celda: (v) => v.origen === 'COTIZACION' ? 'A medida' : v.origen === 'PROFORMA' ? 'Desde proforma' : 'Catálogo' },
          { titulo: 'Vendedor', celda: (v) => n.usuario(v.vendedorId) },
          { titulo: 'Estado', celda: (v) => <EstadoVentaBadge v={v} /> },
          { titulo: 'Cobro', celda: (v) => <CobroBadge v={v} /> },
          { titulo: 'Total', clase: 'num', celda: (v) => <b>{soles(v.total)}</b> },
          { titulo: '', clase: 'acc', celda: (v) => (
            <span className="fila" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap', gap: 6 }}>
              {v.estado !== 'ANULADA' && <button className="btn borde chico hover-rojo" onClick={() => setEditar(v)} aria-label={`Editar la venta ${v.numero}`}><Icon name="edit" size={14} /> Editar</button>}
              <Link className="btn-ico" to={`/ventas/${v.id}`} aria-label="Ver detalle" title="Ver detalle"><Icon name="eye" size={15} /></Link>
            </span>
          ) },
        ]} />
      {editar && <ComprobanteModal venta={editar} onClose={() => setEditar(null)} />}
    </>
  )
}
