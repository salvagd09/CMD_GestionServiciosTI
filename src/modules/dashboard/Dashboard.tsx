import { BarrasH, Columnas } from '../../components/Charts'
import { CobroBadge, EstadoVentaBadge, StockBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Caja, CanalTag, Kpi, Tabla, TituloPagina } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { CANALES, fecha, fechaHora, soles } from '../../core/format'
import { Link } from '../../core/router'
import { estadoProforma } from '../../services/documentos'
import { stockBajo } from '../../services/productos'
import { porCanal, rangoPredefinido, resumen, serieTemporal, ventasEfectivas } from '../../services/reportes'
import { porValidar, saldo } from '../../services/ventas'

export default function Dashboard() {
  const { db, user, puede } = useApp()
  const n = nombreDe(db)
  const esAdmin = user!.rol === 'ADMIN'
  const mes = rangoPredefinido('mes')
  const r30 = rangoPredefinido('30d')
  const hoy = rangoPredefinido('7d').hasta
  const delMes = ventasEfectivas(db, mes).filter((v) => esAdmin || v.vendedorId === user!.id)
  const deHoy = ventasEfectivas(db, { desde: hoy, hasta: hoy }).filter((v) => esAdmin || v.vendedorId === user!.id)
  const rm = resumen(delMes)
  const pendientesWeb = db.ventas.filter((v) => v.estado === 'PENDIENTE')
  const abonosPorValidar = pendientesWeb.filter((v) => porValidar(v) > 0).length
  const conSaldo = db.ventas.filter((v) => v.estado === 'CONFIRMADA' && saldo(v) > 0.009)
  const pfVigentes = db.proformas.filter((p) => estadoProforma(p) === 'VIGENTE' && (esAdmin || p.vendedorId === user!.id))
  const ctEval = db.cotizaciones.filter((c) => (c.estado === 'EN_EVALUACION' || c.estado === 'ACEPTADA') && (esAdmin || c.vendedorId === user!.id))
  const bajos = stockBajo(db)
  const recientes = [...db.ventas].filter((v) => esAdmin || v.vendedorId === user!.id).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 8)

  const accesos = esAdmin
    ? [
        { to: '/reportes', t: 'Reportes de desempeño' },
        { to: '/ventas', t: 'Supervisar ventas' },
        { to: '/inventario', t: 'Gestionar inventario' },
        { to: '/catalogo', t: 'Gestionar productos' },
        { to: '/usuarios', t: 'Usuarios y roles' },
      ]
    : [
        { to: '/ventas/nueva', t: 'Registrar venta' },
        { to: '/proformas/nueva', t: 'Generar proforma' },
        { to: '/cotizaciones/nueva', t: 'Cotización a medida' },
        { to: '/clientes?nuevo=1', t: 'Registrar cliente' },
      ]

  return (
    <>
      <Migas items={[{ etiqueta: 'Inicio' }]} />
      <div className="con-lateral mt">
        <aside>
          <Caja titulo={esAdmin ? 'Accesos de administración' : 'Atención rápida'}>
            <ul className="lista-num">
              {accesos.map((a, i) => <li key={a.to}><Link to={a.to}><span className="num">{i + 1}</span>{a.t}</Link></li>)}
            </ul>
          </Caja>
          <Caja titulo="Stock bajo" chico extra={<Link to={puede('inventario.gestionar') ? '/inventario' : '/catalogo'} style={{ fontSize: 12 }}>Ver todo</Link>}>
            {bajos.length === 0 && <p className="texto-sec">Todo el catálogo tiene stock suficiente.</p>}
            <ul className="lista-num">
              {bajos.slice(0, 6).map((p) => (
                <li key={p.id} className="fila entre" style={{ alignItems: 'flex-start' }}>
                  <span style={{ maxWidth: '58%' }}><b style={{ fontSize: 13 }}>{p.nombre}</b><br /><small className="texto-sec">mín. {p.stockMinimo}</small></span>
                  <StockBadge p={p} />
                </li>
              ))}
            </ul>
          </Caja>
        </aside>

        <div>
          <TituloPagina titulo={`Hola, ${user!.nombre.split(' ')[0]}`} sub={esAdmin ? 'Resumen comercial de la empresa' : 'Resumen de tu actividad comercial'} />
          <div className="grid grid-4">
            <Kpi etiqueta={esAdmin ? 'Ventas del mes' : 'Mis ventas del mes'} valor={soles(rm.total)} sub={`${rm.cantidad} ventas · ticket ${soles(rm.ticket)}`} />
            <Kpi etiqueta="Ventas de hoy" tono="celeste" valor={deHoy.length} sub={soles(resumen(deHoy).total)} />
            <Kpi etiqueta="Pedidos web pendientes" tono="rojo" valor={pendientesWeb.length} sub={<Link to="/pagos">{abonosPorValidar} abonos por validar →</Link>} />
            <Kpi etiqueta={esAdmin ? 'Ventas con saldo' : 'Proformas / cotizaciones'} tono="gris"
              valor={esAdmin ? conSaldo.length : `${pfVigentes.length} / ${ctEval.length}`}
              sub={esAdmin ? soles(conSaldo.reduce((s, v) => s + saldo(v), 0)) + ' por cobrar' : 'vigentes / en curso'} />
          </div>

          {esAdmin && (
            <div className="grid grid-2 mt">
              <Caja titulo="Ventas de los últimos 30 días" chico>
                <Columnas datos={serieTemporal(ventasEfectivas(db, r30), r30).map((d) => ({ ...d, detalle: `${d.cantidad} ventas` }))} formato={soles} alto={220} />
              </Caja>
              <Caja titulo="Ventas del mes por canal" chico>
                <BarrasH datos={porCanal(delMes).map((c) => ({ id: c.id, etiqueta: CANALES[c.id], valor: c.valor, detalle: `${c.cantidad} ventas` }))} formato={soles} />
                <p className="texto-sec" style={{ marginTop: 16 }}>Más detalle por vendedor, periodo y producto en <Link to="/reportes">Reportes</Link>.</p>
              </Caja>
            </div>
          )}

          {!esAdmin && (pfVigentes.length > 0 || ctEval.length > 0) && (
            <div className="grid grid-2 mt">
              <Caja titulo="Proformas vigentes" chico extra={<Link to="/proformas" style={{ fontSize: 12 }}>Ver todas</Link>}>
                {pfVigentes.length === 0 && <p className="texto-sec">No tienes proformas vigentes.</p>}
                <ul className="lista-num">
                  {pfVigentes.slice(0, 4).map((p, i) => <li key={p.id}><Link to={`/proformas/${p.id}`}><span className="num">{i + 1}</span>{p.numero} · {n.cliente(p.clienteId)}</Link></li>)}
                </ul>
              </Caja>
              <Caja titulo="Cotizaciones a medida en curso" chico extra={<Link to="/cotizaciones" style={{ fontSize: 12 }}>Ver todas</Link>}>
                {ctEval.length === 0 && <p className="texto-sec">No tienes cotizaciones en curso.</p>}
                <ul className="lista-num">
                  {ctEval.slice(0, 4).map((c, i) => <li key={c.id}><Link to={`/cotizaciones/${c.id}`}><span className="num">{i + 1}</span>{c.numero} · {c.tipoMueble}</Link></li>)}
                </ul>
              </Caja>
            </div>
          )}

          <div className="mt">
            <div className="fila entre"><h3 style={{ textTransform: 'uppercase', fontSize: 18 }}>{esAdmin ? 'Últimas operaciones' : 'Mis últimas ventas'}</h3><Link to="/ventas">Ver todas <Icon name="arrowRight" size={13} /></Link></div>
            <Tabla filas={recientes} clave={(v) => v.id} porPagina={8} etiqueta="ventas"
              columnas={[
                { titulo: 'N.°', celda: (v) => <Link to={`/ventas/${v.id}`}><b>{v.numero}</b></Link> },
                { titulo: 'Fecha', celda: (v) => fecha(v.fecha) },
                { titulo: 'Cliente', celda: (v) => n.cliente(v.clienteId) },
                { titulo: 'Canal', celda: (v) => <CanalTag canal={v.canal} /> },
                ...(esAdmin ? [{ titulo: 'Vendedor', celda: (v: typeof recientes[number]) => n.usuario(v.vendedorId) }] : []),
                { titulo: 'Estado', celda: (v) => <EstadoVentaBadge v={v} /> },
                { titulo: 'Cobro', celda: (v) => <CobroBadge v={v} /> },
                { titulo: 'Total', clase: 'num', celda: (v) => <b>{soles(v.total)}</b> },
              ]} />
          </div>

          {esAdmin && (
            <Caja titulo="Actividad reciente (auditoría)" chico className="mt" extra={<Link to="/auditoria" style={{ fontSize: 12 }}>Ver auditoría</Link>}>
              <ul className="linea-tiempo">
                {db.auditoria.slice(0, 6).map((a) => (
                  <li key={a.id}><span className="punto ok"><Icon name="check" size={12} stroke={3} /></span>
                    <div><b>{a.accion}</b> · {a.detalle}<small>{fechaHora(a.fecha)} · {n.usuario(a.usuarioId)} · {a.modulo}</small></div></li>
                ))}
              </ul>
            </Caja>
          )}
        </div>
      </div>
    </>
  )
}
