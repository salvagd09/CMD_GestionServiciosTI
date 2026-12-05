import { useState } from 'react'
import { CobroBadge, EstadoPagoBadge, EstadoVentaBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Aviso, Caja, CanalTag, Campo, Modal, TituloPagina, Vacio } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { DESTINOS, fecha, fechaHora, METODOS, round2, soles } from '../../core/format'
import { Link } from '../../core/router'
import { abonoRequerido, actualizarComprobante, anularVenta, pagado, porValidar, saldo, subtotal } from '../../services/ventas'
import { RegistrarPagoModal, ValidarPagoModal } from '../pagos/PagoModal'

export default function VentaDetalle({ id }: { id: string }) {
  const { db, run, puede } = useApp()
  const n = nombreDe(db)
  const v = db.ventas.find((x) => x.id === id)
  const [pagoModal, setPagoModal] = useState(false)
  const [validar, setValidar] = useState<string | null>(null)
  const [anular, setAnular] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [comp, setComp] = useState<string | null>(null)
  if (!v) return <Vacio texto="La venta no existe." />
  const cli = db.clientes.find((c) => c.id === v.clienteId)
  const cot = db.cotizaciones.find((c) => c.id === v.cotizacionId)
  const pf = db.proformas.find((p) => p.id === v.proformaId)
  const pend = round2(v.total - pagado(v) - porValidar(v))
  const esWeb = v.canal === 'WEB'

  // Línea de tiempo según el proceso comercial (BPMN)
  const pasos: { t: string; s?: string; ok: boolean }[] = esWeb
    ? [
        { t: 'Solicitud web registrada', s: fechaHora(v.fecha), ok: true },
        { t: `Abono del ${v.destino === 'LIMA' ? '80' : '100'} % validado`, s: `${soles(pagado(v))} de ${soles(abonoRequerido(v))} exigidos`, ok: v.estado === 'CONFIRMADA' },
        { t: 'Pedido confirmado y stock descontado', s: v.fechaConfirmacion ? fechaHora(v.fechaConfirmacion) : undefined, ok: v.estado === 'CONFIRMADA' },
        ...(v.destino === 'LIMA' ? [{ t: 'Saldo del 20 % cobrado contra entrega', ok: v.estado === 'CONFIRMADA' && saldo(v) <= 0.009 }] : []),
        { t: 'Historial comercial actualizado', ok: v.estado === 'CONFIRMADA' },
      ]
    : [
        { t: 'Atención directa registrada', s: fechaHora(v.fecha), ok: true },
        ...(cot ? [{ t: `Cotización ${cot.numero} aceptada`, ok: true }] : pf ? [{ t: `Proforma ${pf.numero}`, ok: true }] : []),
        { t: 'Venta efectiva confirmada', s: v.fechaConfirmacion ? fechaHora(v.fechaConfirmacion) : undefined, ok: v.estado === 'CONFIRMADA' },
        { t: v.origen === 'COTIZACION' ? 'Pedido personalizado (no afecta stock)' : 'Stock de catálogo descontado', ok: v.estado === 'CONFIRMADA' },
        { t: 'Pago completo', s: saldo(v) > 0 ? `Saldo ${soles(saldo(v))}` : undefined, ok: saldo(v) <= 0.009 },
      ]
  const actual = pasos.findIndex((p) => !p.ok)

  return (
    <>
      <Migas items={[{ etiqueta: 'Ventas y pedidos', to: '/ventas' }, { etiqueta: v.numero }]} />
      <TituloPagina titulo={`Venta ${v.numero}`} sub={<span className="fila"><EstadoVentaBadge v={v} /><CobroBadge v={v} /><CanalTag canal={v.canal} /></span>}
        acciones={<>
          {puede('pagos.validar') && v.estado !== 'ANULADA' && pend > 0.009 && <button className="btn azul" onClick={() => setPagoModal(true)}><Icon name="wallet" size={15} /> Registrar pago</button>}
          {puede('ventas.supervisar') && v.estado !== 'ANULADA' && <button className="btn borde" onClick={() => setAnular(true)}><Icon name="x" size={15} /> Anular</button>}
          <button className="btn borde" onClick={() => print()}><Icon name="print" size={15} /> Imprimir</button>
        </>} />

      {v.estado === 'PENDIENTE' && <Aviso tono="warn" titulo="Solicitud pendiente de abono">El pedido web se registrará como venta efectiva cuando se valide el abono exigido ({soles(abonoRequerido(v))}). Mientras tanto no afecta el stock.</Aviso>}
      {v.estado === 'ANULADA' && <Aviso tono="err" titulo="Venta anulada">{v.notas.split('\n').pop()}</Aviso>}

      <div className="con-resumen">
        <div className="grid">
          <Caja titulo="Datos de la operación" chico>
            <div className="grid grid-2">
              <dl className="dl">
                <dt>Cliente</dt><dd><Link to={`/clientes/${v.clienteId}`}>{cli?.nombre}</Link></dd>
                <dt>Documento</dt><dd>{cli?.tipoDoc} {cli?.numDoc}</dd>
                <dt>Teléfono</dt><dd>{cli?.telefono}</dd>
                <dt>Entrega</dt><dd>{DESTINOS[v.destino]} · {v.direccionEntrega || 'Recojo en tienda'}</dd>
              </dl>
              <dl className="dl">
                <dt>Fecha</dt><dd>{fechaHora(v.fecha)}</dd>
                <dt>Vendedor</dt><dd>{n.usuario(v.vendedorId)}</dd>
                <dt>Origen</dt><dd>{cot ? <Link to={`/cotizaciones/${cot.id}`}>Cotización {cot.numero}</Link> : pf ? <Link to={`/proformas/${pf.id}`}>Proforma {pf.numero}</Link> : 'Catálogo'}</dd>
                <dt>Comprobante SUNAT</dt>
                <dd className="fila">{v.comprobanteSunat || <span className="texto-sec">Sin registrar</span>}
                  {v.estado !== 'ANULADA' && <button className="btn texto chico" onClick={() => setComp(v.comprobanteSunat)}><Icon name="edit" size={13} /></button>}</dd>
              </dl>
            </div>
            {v.notas && v.estado !== 'ANULADA' && <p className="texto-sec" style={{ marginBottom: 0 }}>Notas: {v.notas}</p>}
          </Caja>

          <Caja titulo={cot ? 'Pedido personalizado' : 'Productos'} chico>
            {cot ? (
              <dl className="dl">
                <dt>Mueble</dt><dd>{cot.tipoMueble} — {cot.descripcion}</dd>
                <dt>Medidas</dt><dd>{cot.ancho} × {cot.alto} × {cot.profundidad} cm</dd>
                <dt>Material / color</dt><dd>{cot.material} · {cot.color}</dd>
                <dt>Especificaciones</dt><dd>{cot.especificaciones}</dd>
                <dt>Plazo</dt><dd>{cot.plazoEntregaDias} días</dd>
              </dl>
            ) : (
              <div className="tabla-wrap">
                <table className="tabla">
                  <thead><tr><th>Código</th><th>Producto</th><th className="num">Cant.</th><th className="num">P. unit.</th><th className="num">Importe</th></tr></thead>
                  <tbody>
                    {v.items.map((i) => {
                      const p = db.productos.find((x) => x.id === i.productoId)
                      return <tr key={i.productoId}><td>{p?.codigo}</td><td>{p?.nombre}</td><td className="num">{i.cantidad}</td><td className="num">{soles(i.precioUnit)}</td><td className="num">{soles(i.cantidad * i.precioUnit)}</td></tr>
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="totales">
              {!cot && <div><span>Subtotal</span><span>{soles(subtotal(v.items))}</span></div>}
              {v.descuento > 0 && <div><span>Descuento</span><span>− {soles(v.descuento)}</span></div>}
              <div className="total"><span>Total</span><span>{soles(v.total)}</span></div>
            </div>
          </Caja>

          <Caja titulo="Pagos y saldos" chico extra={<span className="fila" style={{ fontSize: 13, fontWeight: 600 }}>Pagado {soles(pagado(v))} · Saldo <b style={{ color: saldo(v) > 0 ? 'var(--rojo)' : 'var(--ok)' }}>{soles(Math.max(0, saldo(v)))}</b></span>}>
            {v.pagos.length === 0 ? <p className="texto-sec">Aún no se registran pagos.</p> : (
              <div className="tabla-wrap">
                <table className="tabla">
                  <thead><tr><th>Fecha</th><th>Tipo</th><th>Método</th><th>Operación</th><th>Estado</th><th className="num">Monto</th><th /></tr></thead>
                  <tbody>
                    {v.pagos.map((p) => (
                      <tr key={p.id}>
                        <td>{fecha(p.fecha)}</td>
                        <td>{p.tipo === 'PAGO_TOTAL' ? 'Pago total' : p.tipo === 'ABONO' ? 'Abono' : 'Saldo'}{p.observacion && <><br /><small className="texto-sec">{p.observacion}</small></>}</td>
                        <td>{METODOS[p.metodo]}</td>
                        <td>{p.nroOperacion || '—'}</td>
                        <td><EstadoPagoBadge e={p.estado} />{p.validadoPor && <><br /><small className="texto-sec">por {n.usuario(p.validadoPor)}</small></>}</td>
                        <td className="num"><b>{soles(p.monto)}</b></td>
                        <td className="acc">{p.estado === 'POR_VALIDAR' && puede('pagos.validar') && <button className="btn verde chico" onClick={() => setValidar(p.id)}>Validar</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Caja>
        </div>

        <aside>
          <Caja titulo="Seguimiento" chico>
            <ul className="linea-tiempo">
              {pasos.map((p, i) => (
                <li key={p.t}>
                  <span className={`punto ${p.ok ? 'ok' : i === actual && v.estado !== 'ANULADA' ? 'actual' : ''}`}>{p.ok && <Icon name="check" size={12} stroke={3} />}</span>
                  <div><b style={{ color: p.ok ? undefined : 'var(--texto-3)' }}>{p.t}</b>{p.s && <small>{p.s}</small>}</div>
                </li>
              ))}
            </ul>
            <p className="texto-sec" style={{ fontSize: 12, marginBottom: 0 }}>El seguimiento se limita al ámbito comercial; transporte y fabricación están fuera del alcance.</p>
          </Caja>
        </aside>
      </div>

      {pagoModal && <RegistrarPagoModal venta={v} onClose={() => setPagoModal(false)} />}
      {validar && <ValidarPagoModal venta={v} pagoId={validar} onClose={() => setValidar(null)} />}
      {anular && (
        <Modal titulo={`Anular venta ${v.numero}`} onClose={() => setAnular(false)}
          pie={<><button className="btn borde" onClick={() => setAnular(false)}>Volver</button>
            <button className="btn" onClick={() => { if (run((d, c) => anularVenta(d, c, v.id, motivo), 'Venta anulada.')) setAnular(false) }}>Anular venta</button></>}>
          <Aviso tono="warn" titulo="Esta acción no se puede deshacer">{v.stockDescontado ? 'El stock de los productos será devuelto al inventario.' : 'La venta no había descontado stock.'} Si se emitió comprobante, gestiona la nota de crédito en SUNAT.</Aviso>
          <Campo label="Motivo" req><textarea className="textarea" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
        </Modal>
      )}
      {comp !== null && (
        <Modal titulo="Comprobante emitido en SUNAT" onClose={() => setComp(null)}
          pie={<><button className="btn borde" onClick={() => setComp(null)}>Cancelar</button>
            <button className="btn" onClick={() => { if (run((d, c) => actualizarComprobante(d, c, v.id, comp), 'Comprobante registrado.')) setComp(null) }}>Guardar</button></>}>
          <Campo label="Serie y número" ayuda="El sistema no emite comprobantes; solo guarda la referencia de la boleta o factura emitida en SUNAT.">
            <input className="input" value={comp} onChange={(e) => setComp(e.target.value)} placeholder="B001-000123" />
          </Campo>
        </Modal>
      )}
    </>
  )
}
