import { useMemo, useState } from 'react'
import { ItemsEditor } from '../../components/ItemsEditor'
import { Icon, iconoCanal } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Aviso, Caja, Campo, TituloPagina } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { CANALES, METODOS, round2, soles } from '../../core/format'
import { navigate, useRoute } from '../../core/router'
import type { Canal, Destino, ItemCatalogo, MetodoPago, OrigenVenta } from '../../core/types'
import { estadoProforma, totalProforma } from '../../services/documentos'
import { porcentajeAbono, registrarVenta, subtotal } from '../../services/ventas'
import { SelectorCliente } from '../clientes/ClienteForm'

export default function VentaForm() {
  const { db, run } = useApp()
  const n = nombreDe(db)
  const { query } = useRoute()
  // Valores iniciales según la URL (?canal=WEB, ?proforma=, ?cotizacion=, ?cliente=, ?producto=)
  const [ini] = useState(() => {
    const pf = db.proformas.find((p) => p.id === query.get('proforma'))
    const ct = db.cotizaciones.find((c) => c.id === query.get('cotizacion'))
    const prod = db.productos.find((x) => x.id === query.get('producto'))
    const canal: Canal = pf?.canal ?? ct?.canal ?? ((query.get('canal') as Canal) || 'TIENDA')
    return {
      canal,
      origen: (ct ? 'COTIZACION' : pf ? 'PROFORMA' : 'CATALOGO') as OrigenVenta,
      clienteId: pf?.clienteId ?? ct?.clienteId ?? query.get('cliente') ?? '',
      items: pf ? pf.items.map((i) => ({ ...i })) : prod ? [{ productoId: prod.id, cantidad: 1, precioUnit: prod.precio }] : [],
      descuento: pf?.descuento ?? 0,
      proformaId: pf?.id ?? '',
      cotizacionId: ct?.id ?? '',
      metodo: (canal === 'WEB' ? 'TRANSFERENCIA' : 'EFECTIVO') as MetodoPago,
    }
  })
  const [canal, setCanal] = useState<Canal>(ini.canal)
  const [origen, setOrigen] = useState<OrigenVenta>(ini.origen)
  const [clienteId, setClienteId] = useState(ini.clienteId)
  const [items, setItems] = useState<ItemCatalogo[]>(ini.items)
  const [descuento, setDescuento] = useState(ini.descuento)
  const [proformaId, setProformaId] = useState(ini.proformaId)
  const [cotizacionId, setCotizacionId] = useState(ini.cotizacionId)
  const [destino, setDestino] = useState<Destino>('LIMA')
  const [direccionManual, setDireccion] = useState<string | null>(null)
  const [conPago, setConPago] = useState(true)
  const [monto, setMonto] = useState<number | ''>('')
  const [metodo, setMetodo] = useState<MetodoPago>(ini.metodo)
  const [operacion, setOperacion] = useState('')
  const [comprobante, setComprobante] = useState('')
  const [notas, setNotas] = useState('')

  const esWeb = canal === 'WEB'
  const proformasDisp = db.proformas.filter((p) => estadoProforma(p) === 'VIGENTE')
  const cotizDisp = db.cotizaciones.filter((c) => c.estado === 'EN_EVALUACION' || c.estado === 'ACEPTADA')
  const cot = db.cotizaciones.find((c) => c.id === cotizacionId)
  const cliente = db.clientes.find((x) => x.id === clienteId)
  const direccion = direccionManual ?? (cliente ? [cliente.direccion, cliente.distrito].filter(Boolean).join(', ') : '')

  const elegirCanal = (c: Canal) => {
    setCanal(c)
    if (c === 'WEB') { setOrigen('CATALOGO'); setMetodo('TRANSFERENCIA') }
  }
  const elegirProforma = (id: string) => {
    setProformaId(id)
    const pf = db.proformas.find((p) => p.id === id)
    if (pf) { setItems(pf.items.map((i) => ({ ...i }))); setDescuento(pf.descuento); setClienteId(pf.clienteId); setCanal(pf.canal) }
  }
  const elegirCotizacion = (id: string) => {
    setCotizacionId(id)
    const ct = db.cotizaciones.find((c) => c.id === id)
    if (ct) { setClienteId(ct.clienteId); setCanal(ct.canal) }
  }

  const total = origen === 'COTIZACION' ? cot?.precioAcordado ?? 0 : round2(subtotal(items) - descuento)
  const pct = porcentajeAbono(canal, destino)
  const requerido = round2(total * pct)
  const montoEf = monto === '' ? (esWeb ? requerido : total) : monto
  const faltaStock = useMemo(() => origen !== 'COTIZACION' && !esWeb && items.some((i) => i.cantidad > (db.productos.find((p) => p.id === i.productoId)?.stock ?? 0)), [items, db.productos, origen, esWeb])

  const guardar = () => {
    const id = run((d, ctx) => registrarVenta(d, ctx, {
      clienteId, canal, origen, items, descuento,
      proformaId: origen === 'PROFORMA' ? proformaId : undefined,
      cotizacionId: origen === 'COTIZACION' ? cotizacionId : undefined,
      destino, direccionEntrega: direccion, comprobanteSunat: comprobante, notas,
      pago: conPago && montoEf > 0 ? { monto: montoEf, metodo, nroOperacion: operacion } : undefined,
    }), esWeb ? 'Solicitud web registrada. Queda pendiente hasta validar el abono.' : 'Venta registrada y confirmada.')
    if (typeof id === 'string') navigate(`/ventas/${id}`)
  }

  return (
    <>
      <Migas items={[{ etiqueta: 'Ventas y pedidos', to: '/ventas' }, { etiqueta: esWeb ? 'Nueva solicitud web' : 'Registrar venta' }]} />
      <TituloPagina titulo={esWeb ? 'Registrar solicitud web' : 'Registrar venta'} sub="Completa los datos de la operación. Los campos con * son obligatorios." />

      <div className="con-resumen">
        <div className="grid">
          <Caja titulo="1. Canal de atención" chico>
            <div className="opciones-radio">
              {(Object.keys(CANALES) as Canal[]).map((c) => (
                <label key={c} className={`opcion ${canal === c ? 'activo' : ''}`}>
                  <input type="radio" name="canal" checked={canal === c} onChange={() => elegirCanal(c)} />
                  <span><b className="fila" style={{ gap: 6 }}><Icon name={iconoCanal[c]} size={16} />{CANALES[c]}</b>
                    <small>{c === 'WEB' ? 'Solo catálogo · requiere abono' : 'Atención directa'}</small></span>
                </label>
              ))}
            </div>
          </Caja>

          {!esWeb && (
            <Caja titulo="2. Tipo de venta" chico>
              <div className="opciones-radio">
                {([['CATALOGO', 'Productos de catálogo', 'Descuenta stock al confirmar'], ['PROFORMA', 'Desde proforma', `${proformasDisp.length} vigentes`], ['COTIZACION', 'Pedido a medida', `${cotizDisp.length} cotizaciones en curso`]] as const).map(([k, t, s]) => (
                  <label key={k} className={`opcion ${origen === k ? 'activo' : ''}`}>
                    <input type="radio" name="origen" checked={origen === k} onChange={() => setOrigen(k)} />
                    <span><b>{t}</b><small>{s}</small></span>
                  </label>
                ))}
              </div>
              {origen === 'PROFORMA' && (
                <Campo label="Proforma" req className="mt">
                  <select className="select" value={proformaId} onChange={(e) => elegirProforma(e.target.value)}>
                    <option value="">Selecciona una proforma vigente…</option>
                    {proformasDisp.map((p) => <option key={p.id} value={p.id}>{p.numero} · {n.cliente(p.clienteId)} · {soles(totalProforma(p))}</option>)}
                  </select>
                </Campo>
              )}
              {origen === 'COTIZACION' && (
                <Campo label="Cotización a medida" req className="mt" ayuda="Los pedidos personalizados no afectan el stock de muebles terminados.">
                  <select className="select" value={cotizacionId} onChange={(e) => elegirCotizacion(e.target.value)}>
                    <option value="">Selecciona una cotización…</option>
                    {cotizDisp.map((c) => <option key={c.id} value={c.id}>{c.numero} · {c.tipoMueble} · {n.cliente(c.clienteId)} · {soles(c.precioAcordado)}</option>)}
                  </select>
                </Campo>
              )}
            </Caja>
          )}

          <Caja titulo={`${esWeb ? 2 : 3}. Cliente`} chico>
            <SelectorCliente valor={clienteId} onChange={setClienteId} />
          </Caja>

          {origen !== 'COTIZACION' ? (
            <Caja titulo={`${esWeb ? 3 : 4}. Productos`} chico>
              <ItemsEditor items={items} onChange={setItems} descuento={descuento} onDescuento={setDescuento} validarStock />
              {esWeb && <p className="texto-sec" style={{ marginTop: 10 }}>El stock se descontará solo cuando se valide el abono y se confirme el pedido.</p>}
            </Caja>
          ) : cot && (
            <Caja titulo="4. Detalle del pedido a medida" chico>
              <dl className="dl">
                <dt>Mueble</dt><dd>{cot.tipoMueble} — {cot.descripcion}</dd>
                <dt>Medidas</dt><dd>{cot.ancho} × {cot.alto} × {cot.profundidad} cm (ancho × alto × prof.)</dd>
                <dt>Material / color</dt><dd>{cot.material} · {cot.color}</dd>
                <dt>Especificaciones</dt><dd>{cot.especificaciones}</dd>
                <dt>Precio acordado</dt><dd><b>{soles(cot.precioAcordado)}</b></dd>
              </dl>
            </Caja>
          )}

          <Caja titulo={`${esWeb ? 4 : 5}. Entrega`} chico>
            <div className="form-grid">
              <Campo label="Destino" req>
                <select className="select" value={destino} onChange={(e) => setDestino(e.target.value as Destino)}>
                  <option value="LIMA">Lima</option><option value="PROVINCIA">Provincia</option>
                </select>
              </Campo>
              <Campo label="Dirección de entrega"><input className="input" value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Recojo en tienda o dirección" /></Campo>
            </div>
          </Caja>

          <Caja titulo={`${esWeb ? 5 : 6}. ${esWeb ? 'Abono' : 'Pago'}`} chico>
            {esWeb && (
              <Aviso titulo={`Abono exigido: ${pct * 100} % (${soles(requerido)})`}>
                {destino === 'LIMA' ? 'Para Lima se exige el 80 %; el 20 % restante se cobra contra entrega.' : 'Para provincias se exige el 100 % del pedido antes de registrarlo.'} El abono quedará <b>por validar</b> en Pagos y saldos.
              </Aviso>
            )}
            <label className="check mb"><input type="checkbox" checked={conPago} onChange={(e) => setConPago(e.target.checked)} /> {esWeb ? 'El cliente ya envió el comprobante del abono' : 'Registrar pago ahora'}</label>
            {conPago && (
              <div className="form-grid tres">
                <Campo label="Monto (S/)" req><input className="input" type="number" min={0} step="0.01" value={monto === '' ? montoEf : monto} onChange={(e) => setMonto(e.target.value === '' ? '' : +e.target.value)} /></Campo>
                <Campo label="Método" req>
                  <select className="select" value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)}>
                    {Object.entries(METODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Campo>
                <Campo label="N.° de operación"><input className="input" value={operacion} onChange={(e) => setOperacion(e.target.value)} placeholder="Opcional" /></Campo>
              </div>
            )}
            {!esWeb && conPago && montoEf < total && total > 0 && <p className="texto-sec">Quedará un saldo pendiente de {soles(round2(total - montoEf))}.</p>}
          </Caja>

          <Caja titulo="Datos adicionales" chico>
            <div className="form-grid">
              <Campo label="Comprobante SUNAT" ayuda="Número de boleta/factura emitida en SUNAT (se puede registrar después).">
                <input className="input" value={comprobante} onChange={(e) => setComprobante(e.target.value)} placeholder="B001-000123" />
              </Campo>
              <Campo label="Notas"><input className="input" value={notas} onChange={(e) => setNotas(e.target.value)} /></Campo>
            </div>
          </Caja>
        </div>

        <aside className="resumen-fijo">
          <Caja titulo="Resumen" chico>
            <dl className="dl" style={{ gridTemplateColumns: '1fr auto' }}>
              <dt>Canal</dt><dd>{CANALES[canal]}</dd>
              <dt>Cliente</dt><dd>{clienteId ? n.cliente(clienteId) : '—'}</dd>
              <dt>Tipo</dt><dd>{origen === 'COTIZACION' ? 'A medida' : origen === 'PROFORMA' ? 'Proforma' : 'Catálogo'}</dd>
              <dt>Ítems</dt><dd>{origen === 'COTIZACION' ? (cot ? 1 : 0) : items.reduce((s, i) => s + i.cantidad, 0)}</dd>
              {conPago && <><dt>{esWeb ? 'Abono' : 'Pago'}</dt><dd>{soles(montoEf || 0)}</dd></>}
            </dl>
            <div className="totales" style={{ width: '100%' }}><div className="total"><span>Total</span><span>{soles(total)}</span></div></div>
            {faltaStock && <div className="mt"><Aviso tono="err" titulo="Stock insuficiente">Ajusta las cantidades o registra una cotización.</Aviso></div>}
            {esWeb && conPago && montoEf < requerido - 0.009 && <div className="mt"><Aviso tono="warn" titulo="Abono incompleto">El pedido seguirá pendiente hasta completar el {pct * 100} %.</Aviso></div>}
            <div className="grid mt" style={{ gap: 10 }}>
              <button className="btn" onClick={guardar} disabled={faltaStock || total <= 0}>
                <Icon name="check" size={16} /> {esWeb ? 'Registrar solicitud' : 'Confirmar venta'}
              </button>
              <button className="btn borde" onClick={() => history.back()}>Cancelar</button>
            </div>
          </Caja>
        </aside>
      </div>
    </>
  )
}
