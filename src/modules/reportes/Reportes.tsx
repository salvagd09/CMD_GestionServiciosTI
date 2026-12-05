import { useMemo, useState, type ReactNode } from 'react'
import { BarrasH, Columnas } from '../../components/Charts'
import { StockBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Caja, Campo, Kpi, Segmentado, TituloPagina } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { CANALES, PLANES, soles } from '../../core/format'
import { PLANES_DETALLE } from '../../core/permissions'
import { Link } from '../../core/router'
import { porCanal, porVendedor, rangoPredefinido, resumen, serieTemporal, topProductos, ventasEfectivas, type Rango } from '../../services/reportes'

type Pre = '7d' | '30d' | 'mes' | '90d' | '6m' | 'anio'
const PRESETS: { id: Pre; etiqueta: string }[] = [
  { id: '7d', etiqueta: '7 días' }, { id: '30d', etiqueta: '30 días' }, { id: 'mes', etiqueta: 'Este mes' },
  { id: '90d', etiqueta: '90 días' }, { id: '6m', etiqueta: '6 meses' }, { id: 'anio', etiqueta: 'Este año' },
]

/** Bloque restringido por el plan contratado. */
function SegunPlan({ habilitado, children }: { habilitado: boolean; children: ReactNode }) {
  const { db } = useApp()
  if (habilitado) return <>{children}</>
  return (
    <div className="bloqueado">
      <div className="velo"><div><Icon name="lock" size={28} /><p><b>Disponible desde el plan PYME</b><br /><span className="texto-sec">Tu plan actual es {PLANES[db.empresa.plan]}.</span></p><Link className="btn chico azul" to="/configuracion">Ver planes</Link></div></div>
      <div aria-hidden="true" style={{ filter: 'blur(3px)' }}>{children}</div>
    </div>
  )
}

/** Vista de tabla alternativa para cada gráfico (accesibilidad). */
function ConTabla({ titulo, filas, columnas, children }: { titulo: string; filas: (string | number)[][]; columnas: string[]; children: ReactNode }) {
  const [tabla, setTabla] = useState(false)
  return (
    <Caja titulo={titulo} chico extra={<button className="btn texto chico" onClick={() => setTabla((t) => !t)}><Icon name={tabla ? 'chart' : 'list'} size={14} /> {tabla ? 'Gráfico' : 'Tabla'}</button>}>
      {tabla ? (
        <div className="tabla-wrap"><table className="tabla"><thead><tr>{columnas.map((c, i) => <th key={c} className={i ? 'num' : ''}>{c}</th>)}</tr></thead>
          <tbody>{filas.map((f) => <tr key={String(f[0])}>{f.map((v, i) => <td key={i} className={i ? 'num' : ''}>{v}</td>)}</tr>)}</tbody></table></div>
      ) : children}
    </Caja>
  )
}

export default function Reportes() {
  const { db } = useApp()
  const plan = PLANES_DETALLE[db.empresa.plan]
  const [pre, setPre] = useState<Pre | ''>('6m')
  const [rango, setRango] = useState<Rango>(rangoPredefinido('6m'))
  const vs = useMemo(() => ventasEfectivas(db, rango), [db, rango])
  const r = resumen(vs)
  const serie = useMemo(() => serieTemporal(vs, rango), [vs, rango])
  const vend = porVendedor(db, vs)
  const can = porCanal(vs)
  const top = topProductos(db, vs)
  const stock = [...db.productos].filter((p) => p.activo).sort((a, b) => a.stock - a.stockMinimo - (b.stock - b.stockMinimo)).slice(0, 8)
  const personalizados = vs.filter((v) => v.origen === 'COTIZACION')

  const exportarCSV = () => {
    const filas = [['N°', 'Fecha', 'Cliente', 'Canal', 'Vendedor', 'Origen', 'Total']]
    for (const v of vs) filas.push([v.numero, v.fecha.slice(0, 10), db.clientes.find((c) => c.id === v.clienteId)?.nombre ?? '', CANALES[v.canal], db.usuarios.find((u) => u.id === v.vendedorId)?.nombre ?? '', v.origen, v.total.toFixed(2)])
    const csv = '﻿' + filas.map((f) => f.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `ventas_${rango.desde}_${rango.hasta}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      <Migas items={[{ etiqueta: 'Reportes' }]} />
      <TituloPagina titulo="Reportes comerciales" sub="Ventas efectivas (confirmadas) por periodo, vendedor y canal; productos más vendidos y niveles de stock."
        acciones={<><button className="btn borde" onClick={exportarCSV}><Icon name="download" size={15} /> Exportar CSV</button><button className="btn borde" onClick={() => print()}><Icon name="print" size={15} /> Imprimir</button></>} />

      <div className="filtros no-print">
        <Campo label="Periodo"><Segmentado opciones={PRESETS} valor={pre as Pre} onChange={(p) => { setPre(p); setRango(rangoPredefinido(p)) }} /></Campo>
        <Campo label="Desde"><input className="input" type="date" value={rango.desde} max={rango.hasta} onChange={(e) => { setPre(''); setRango({ ...rango, desde: e.target.value }) }} /></Campo>
        <Campo label="Hasta"><input className="input" type="date" value={rango.hasta} min={rango.desde} onChange={(e) => { setPre(''); setRango({ ...rango, hasta: e.target.value }) }} /></Campo>
      </div>

      <div className="grid grid-4 mb">
        <Kpi etiqueta="Monto vendido" valor={soles(r.total)} sub={`${rango.desde} al ${rango.hasta}`} />
        <Kpi etiqueta="Ventas efectivas" tono="celeste" valor={r.cantidad} />
        <Kpi etiqueta="Ticket promedio" tono="gris" valor={soles(r.ticket)} />
        <Kpi etiqueta="Pedidos a medida" tono="rojo" valor={personalizados.length} sub={soles(resumen(personalizados).total)} />
      </div>

      <ConTabla titulo="Ventas por periodo" columnas={['Periodo', 'Ventas', 'Monto']} filas={serie.map((s) => [s.etiqueta, s.cantidad, soles(s.valor)])}>
        <Columnas datos={serie.map((s) => ({ ...s, detalle: `${s.cantidad} ventas` }))} formato={soles} />
      </ConTabla>

      <div className="grid grid-2 mt">
        <SegunPlan habilitado={plan.reportesVendedorCanal}>
          <ConTabla titulo="Ventas por vendedor" columnas={['Vendedor', 'Ventas', 'Monto']} filas={vend.map((v) => [v.etiqueta, v.cantidad, soles(v.valor)])}>
            <BarrasH datos={vend.map((v) => ({ ...v, detalle: `${v.cantidad} ventas` }))} formato={soles} />
          </ConTabla>
        </SegunPlan>
        <SegunPlan habilitado={plan.reportesVendedorCanal}>
          <ConTabla titulo="Ventas por canal de atención" columnas={['Canal', 'Ventas', 'Monto']} filas={can.map((c) => [CANALES[c.id], c.cantidad, soles(c.valor)])}>
            <BarrasH datos={can.map((c) => ({ id: c.id, etiqueta: CANALES[c.id], valor: c.valor, detalle: `${c.cantidad} ventas` }))} formato={soles} />
          </ConTabla>
        </SegunPlan>
      </div>

      <div className="grid grid-2 mt">
        <ConTabla titulo="Productos más vendidos (unidades)" columnas={['Producto', 'Unidades', 'Monto']} filas={top.map((t) => [t.etiqueta, t.valor, soles(t.monto)])}>
          {top.length ? <BarrasH datos={top.map((t) => ({ ...t, detalle: soles(t.monto) }))} formato={(n) => `${n} u.`} /> : <p className="texto-sec">Sin ventas de catálogo en el periodo.</p>}
        </ConTabla>
        <Caja titulo="Niveles de stock críticos" chico extra={<Link to="/inventario" style={{ fontSize: 12 }}>Ir a inventario</Link>}>
          <div className="tabla-wrap"><table className="tabla">
            <thead><tr><th>Producto</th><th className="num">Mín.</th><th>Stock</th></tr></thead>
            <tbody>{stock.map((p) => <tr key={p.id}><td>{p.nombre}</td><td className="num">{p.stockMinimo}</td><td><StockBadge p={p} /></td></tr>)}</tbody>
          </table></div>
        </Caja>
      </div>
    </>
  )
}
