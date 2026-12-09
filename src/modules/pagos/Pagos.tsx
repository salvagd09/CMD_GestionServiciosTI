import { useMemo, useState } from 'react'
import { EstadoPagoBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Badge, Caja, CanalTag, Tabla, TituloPagina } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { DESTINOS, fecha, fechaHora, METODOS, soles } from '../../core/format'
import { Link, useRoute } from '../../core/router'
import type { Pago, Venta } from '../../core/types'
import { abonoRequerido, pagado, porValidar, saldo } from '../../services/ventas'
import { RegistrarPagoModal, ValidarPagoModal } from './PagoModal'

type Vista = 'validar' | 'pendientes' | 'saldos' | 'recordatorios' | 'historial'

export default function Pagos() {
  const { db, puede, modo, ejecutar } = useApp()
  const n = nombreDe(db)
  // ?vista=recordatorios abre directamente esa pestaña (enlace desde la campana de notificaciones)
  const { query } = useRoute()
  const vistaUrl = query.get('vista') as Vista | null
  const [vista, setVista] = useState<Vista>(vistaUrl ?? 'validar')
  const [vistaUrlPrevia, setVistaUrlPrevia] = useState(vistaUrl)
  if (vistaUrl !== vistaUrlPrevia) { setVistaUrlPrevia(vistaUrl); if (vistaUrl) setVista(vistaUrl) }
  const [validar, setValidar] = useState<{ v: Venta; p: string } | null>(null)
  const [pagar, setPagar] = useState<Venta | null>(null)
  const opera = puede('pagos.validar')

  const porValidarLista = useMemo(() => db.ventas.flatMap((v) => v.pagos.filter((p) => p.estado === 'POR_VALIDAR').map((p) => ({ v, p }))).sort((a, b) => a.p.fecha.localeCompare(b.p.fecha)), [db.ventas])
  const pendientes = db.ventas.filter((v) => v.estado === 'PENDIENTE').sort((a, b) => a.fecha.localeCompare(b.fecha))
  const conSaldo = db.ventas.filter((v) => v.estado === 'CONFIRMADA' && saldo(v) > 0.009).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const recordatorios = db.recordatorios ?? []
  const historial = useMemo(() => db.ventas.flatMap((v) => v.pagos.map((p) => ({ v, p }))).sort((a, b) => b.p.fecha.localeCompare(a.p.fecha)), [db.ventas])

  const vistas: { id: Vista; t: string; c: number }[] = [
    { id: 'validar', t: 'Abonos por validar', c: porValidarLista.length },
    { id: 'pendientes', t: 'Solicitudes web pendientes', c: pendientes.length },
    { id: 'saldos', t: 'Saldos por cobrar', c: conSaldo.length },
    ...(modo === 'supabase' || db.recordatorios ? [{ id: 'recordatorios' as const, t: 'Recordatorios de cobro', c: recordatorios.length }] : []),
    { id: 'historial', t: 'Historial de pagos', c: historial.length },
  ]
  type FilaPago = { v: Venta; p: Pago }
  // Si la URL pide una pestaña que no existe en este modo, se muestra la primera
  const actual = vistas.find((x) => x.id === vista) ?? vistas[0]

  return (
    <>
      <Migas items={[{ etiqueta: 'Pagos y saldos' }]} />
      <div className="con-lateral mt">
        <aside>
          <Caja titulo="Pagos y saldos">
            <ul className="lista-num">
              {vistas.map((x, i) => (
                <li key={x.id}><button className={actual.id === x.id ? 'activo' : ''} onClick={() => setVista(x.id)}><span className="num">{i + 1}</span>{x.t}<span className="cuenta">{x.c}</span></button></li>
              ))}
            </ul>
          </Caja>
          <Caja titulo="Reglas del canal web" chico>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7, color: 'var(--texto-2)' }}>
              <li><b>Lima:</b> abono del 80 % antes de registrar el pedido; 20 % contra entrega.</li>
              <li><b>Provincia:</b> abono del 100 %.</li>
              <li>El abono se valida manualmente.</li>
              <li>El stock se descuenta al confirmar la venta.</li>
            </ul>
          </Caja>
        </aside>

        <div>
          <TituloPagina titulo={actual.t}
            sub={{ validar: 'Comprobantes de abono enviados por clientes que esperan validación.', pendientes: 'Pedidos de la página web que aún no se registran como venta efectiva.', saldos: 'Ventas confirmadas con monto pendiente de cobro.', recordatorios: 'Avisos diarios del sistema sobre ventas con saldo pendiente. Se cierran solos cuando la venta se paga.', historial: 'Todos los pagos registrados en el sistema.' }[actual.id]} />

          {actual.id === 'validar' && (
            <Tabla<FilaPago> filas={porValidarLista} clave={(x) => x.p.id} etiqueta="abonos" vacio="No hay abonos por validar."
              columnas={[
                { titulo: 'Venta', celda: ({ v }) => <Link to={`/ventas/${v.id}`}><b>{v.numero}</b></Link> },
                { titulo: 'Recibido', celda: ({ p }) => fechaHora(p.fecha) },
                { titulo: 'Cliente', celda: ({ v }) => n.cliente(v.clienteId) },
                { titulo: 'Destino', celda: ({ v }) => <>{DESTINOS[v.destino]} <small className="texto-sec">({v.destino === 'LIMA' ? '80' : '100'} %)</small></> },
                { titulo: 'Método', celda: ({ p }) => <>{METODOS[p.metodo]}<br /><small className="texto-sec">Op. {p.nroOperacion || '—'}</small></> },
                { titulo: 'Exigido', clase: 'num', celda: ({ v }) => soles(abonoRequerido(v)) },
                { titulo: 'Monto', clase: 'num', celda: ({ p }) => <b>{soles(p.monto)}</b> },
                { titulo: '', clase: 'acc', celda: ({ v, p }) => opera ? <button className="btn verde chico" onClick={() => setValidar({ v, p: p.id })}>Revisar</button> : <Badge tono="warn">Por validar</Badge> },
              ]} />
          )}

          {actual.id === 'pendientes' && (
            <Tabla filas={pendientes} clave={(v) => v.id} etiqueta="solicitudes" vacio="No hay solicitudes web pendientes."
              columnas={[
                { titulo: 'Venta', celda: (v) => <Link to={`/ventas/${v.id}`}><b>{v.numero}</b></Link> },
                { titulo: 'Fecha', celda: (v) => fecha(v.fecha) },
                { titulo: 'Cliente', celda: (v) => n.cliente(v.clienteId) },
                { titulo: 'Destino', celda: (v) => DESTINOS[v.destino] },
                { titulo: 'Total', clase: 'num', celda: (v) => soles(v.total) },
                { titulo: 'Abono exigido', clase: 'num', celda: (v) => soles(abonoRequerido(v)) },
                { titulo: 'Situación', celda: (v) => porValidar(v) > 0 ? <Badge tono="warn">Abono por validar</Badge> : pagado(v) > 0 ? <Badge tono="warn">Abono incompleto</Badge> : <Badge tono="err">Esperando abono</Badge> },
                { titulo: '', clase: 'acc', celda: (v) => opera && porValidar(v) === 0 ? <button className="btn azul chico" onClick={() => setPagar(v)}>Registrar abono</button> : <Link className="btn-ico" to={`/ventas/${v.id}`} aria-label="Ver"><Icon name="eye" size={15} /></Link> },
              ]} />
          )}

          {actual.id === 'saldos' && (
            <Tabla filas={conSaldo} clave={(v) => v.id} etiqueta="ventas con saldo" vacio="No hay saldos pendientes."
              columnas={[
                { titulo: 'Venta', celda: (v) => <Link to={`/ventas/${v.id}`}><b>{v.numero}</b></Link> },
                { titulo: 'Fecha', celda: (v) => fecha(v.fecha) },
                { titulo: 'Cliente', celda: (v) => n.cliente(v.clienteId) },
                { titulo: 'Canal', celda: (v) => <CanalTag canal={v.canal} /> },
                { titulo: 'Tipo', celda: (v) => v.canal === 'WEB' && v.destino === 'LIMA' ? <Badge tono="info">Contra entrega 20 %</Badge> : v.origen === 'COTIZACION' ? 'A medida' : 'Saldo' },
                { titulo: 'Total', clase: 'num', celda: (v) => soles(v.total) },
                { titulo: 'Pagado', clase: 'num', celda: (v) => soles(pagado(v)) },
                { titulo: 'Saldo', clase: 'num', celda: (v) => <b style={{ color: 'var(--rojo)' }}>{soles(saldo(v))}</b> },
                { titulo: '', clase: 'acc', celda: (v) => opera && <button className="btn azul chico" onClick={() => setPagar(v)}>Cobrar</button> },
              ]} />
          )}

          {actual.id === 'recordatorios' && (
            <Tabla filas={recordatorios} clave={(r) => r.id} etiqueta="recordatorios" vacio="No hay recordatorios de cobro pendientes."
              columnas={[
                { titulo: 'Venta', celda: (r) => <Link to={`/ventas/${r.ventaId}`}><b>{db.ventas.find((v) => v.id === r.ventaId)?.numero ?? '—'}</b></Link> },
                { titulo: 'Cliente', celda: (r) => { const v = db.ventas.find((x) => x.id === r.ventaId); return v ? <>{n.cliente(v.clienteId)}<br /><small className="texto-sec">{db.clientes.find((c) => c.id === v.clienteId)?.telefono}</small></> : '—' } },
                ...(puede('ventas.supervisar') ? [{ titulo: 'Vendedor', celda: (r: (typeof recordatorios)[number]) => n.usuario(r.vendedorId) }] : []),
                { titulo: 'Antigüedad', celda: (r) => <Badge tono={r.diasPendiente > 7 ? 'err' : 'warn'}>{r.diasPendiente} {r.diasPendiente === 1 ? 'día' : 'días'}</Badge> },
                { titulo: 'Aviso', celda: (r) => <>{fecha(r.creadoEn)}{r.notificadoEn && <><br /><small className="texto-sec">Enviado por correo</small></>}</> },
                { titulo: 'Saldo', clase: 'num', celda: (r) => <b style={{ color: 'var(--rojo)' }}>{soles(r.saldo)}</b> },
                { titulo: '', clase: 'acc', celda: (r) => {
                  const v = db.ventas.find((x) => x.id === r.ventaId)
                  return <span className="fila" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    {opera && v && <button className="btn azul chico" onClick={() => setPagar(v)}>Cobrar</button>}
                    <button className="btn borde chico" title="Ya se coordinó con el cliente" onClick={() => ejecutar((a) => a.atenderRecordatorio(r.id), 'Recordatorio marcado como gestionado.')}>Gestionado</button>
                  </span>
                } },
              ]} />
          )}

          {actual.id === 'historial' && (
            <Tabla<FilaPago> filas={historial} clave={(x) => x.p.id} etiqueta="pagos" porPagina={15}
              columnas={[
                { titulo: 'Fecha', celda: ({ p }) => fecha(p.fecha) },
                { titulo: 'Venta', celda: ({ v }) => <Link to={`/ventas/${v.id}`}>{v.numero}</Link> },
                { titulo: 'Cliente', celda: ({ v }) => n.cliente(v.clienteId) },
                { titulo: 'Tipo', celda: ({ p }) => (p.tipo === 'PAGO_TOTAL' ? 'Pago total' : p.tipo === 'ABONO' ? 'Abono' : 'Saldo') },
                { titulo: 'Método', celda: ({ p }) => METODOS[p.metodo] },
                { titulo: 'Registró', celda: ({ p }) => n.usuario(p.registradoPor) },
                { titulo: 'Estado', celda: ({ p }) => <EstadoPagoBadge e={p.estado} /> },
                { titulo: 'Monto', clase: 'num', celda: ({ p }) => <b>{soles(p.monto)}</b> },
              ]} />
          )}
        </div>
      </div>

      {validar && <ValidarPagoModal venta={db.ventas.find((x) => x.id === validar.v.id)!} pagoId={validar.p} onClose={() => setValidar(null)} />}
      {pagar && <RegistrarPagoModal venta={db.ventas.find((x) => x.id === pagar.id)!} onClose={() => setPagar(null)} />}
    </>
  )
}
