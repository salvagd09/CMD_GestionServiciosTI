import { EstadoProformaBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Logo, Migas } from '../../components/Layout'
import { Aviso, TituloPagina, Vacio } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { CANALES, fecha, soles } from '../../core/format'
import { Link } from '../../core/router'
import { anularProforma, estadoProforma, totalProforma } from '../../services/documentos'
import { subtotal } from '../../services/ventas'

export default function ProformaDetalle({ id }: { id: string }) {
  const { db, run, puede } = useApp()
  const n = nombreDe(db)
  const p = db.proformas.find((x) => x.id === id)
  if (!p) return <Vacio texto="La proforma no existe." />
  const c = db.clientes.find((x) => x.id === p.clienteId)
  const est = estadoProforma(p)
  const vence = new Date(p.fecha)
  vence.setDate(vence.getDate() + p.validezDias)
  const sinStock = p.items.some((i) => (db.productos.find((x) => x.id === i.productoId)?.stock ?? 0) < i.cantidad)

  return (
    <>
      <Migas items={[{ etiqueta: 'Proformas', to: '/proformas' }, { etiqueta: p.numero }]} />
      <TituloPagina titulo={`Proforma ${p.numero}`} sub={<EstadoProformaBadge e={est} />}
        acciones={<>
          {puede('proformas.generar') && est === 'VIGENTE' && <button className="btn borde" onClick={() => run((d, ctx) => anularProforma(d, ctx, p.id), 'Proforma anulada.')}>Anular</button>}
          <button className="btn borde" onClick={() => print()}><Icon name="print" size={15} /> Imprimir / PDF</button>
          {puede('ventas.registrar') && est === 'VIGENTE' && <Link className="btn" to={`/ventas/nueva?proforma=${p.id}`}><Icon name="cart" size={15} /> Convertir en venta</Link>}
        </>} />
      {est === 'VIGENTE' && sinStock && <div className="no-print"><Aviso tono="warn" titulo="Algunos productos no tienen stock suficiente">Revisa el stock antes de convertir la proforma en venta.</Aviso></div>}
      {p.ventaId && <div className="no-print"><Aviso tono="ok" titulo="Proforma convertida en venta"><Link to={`/ventas/${p.ventaId}`}>Ver venta {db.ventas.find((v) => v.id === p.ventaId)?.numero}</Link></Aviso></div>}

      <article className="documento">
        <div className="doc-cab">
          <div className="fila" style={{ gap: 16, alignItems: 'flex-start' }}>
            <Logo alto={54} />
            <div>
              <b style={{ fontFamily: 'var(--font-titulo)', fontSize: 16 }}>{db.empresa.razonSocial}</b><br />
              <small className="texto-sec">RUC {db.empresa.ruc}<br />{db.empresa.direccion}<br />Tel. {db.empresa.telefono}</small>
            </div>
          </div>
          <div className="doc-num"><small>PROFORMA</small><b>{p.numero}</b><small>Emisión {fecha(p.fecha)}</small></div>
        </div>
        <div className="grid grid-2 mb">
          <dl className="dl" style={{ gridTemplateColumns: '110px 1fr' }}>
            <dt>Cliente</dt><dd>{c?.nombre}</dd>
            <dt>{c?.tipoDoc}</dt><dd>{c?.numDoc}</dd>
            <dt>Teléfono</dt><dd>{c?.telefono}</dd>
          </dl>
          <dl className="dl" style={{ gridTemplateColumns: '110px 1fr' }}>
            <dt>Vendedor</dt><dd>{n.usuario(p.vendedorId)}</dd>
            <dt>Canal</dt><dd>{CANALES[p.canal]}</dd>
            <dt>Válida hasta</dt><dd>{fecha(vence.toISOString())}</dd>
          </dl>
        </div>
        <div className="tabla-wrap">
          <table className="tabla">
            <thead><tr><th>Código</th><th>Descripción</th><th>Medidas / color</th><th className="num">Cant.</th><th className="num">P. unit.</th><th className="num">Importe</th></tr></thead>
            <tbody>
              {p.items.map((i) => {
                const pr = db.productos.find((x) => x.id === i.productoId)
                return <tr key={i.productoId}><td>{pr?.codigo}</td><td>{pr?.nombre}</td><td>{pr?.medidas} · {pr?.color}</td><td className="num">{i.cantidad}</td><td className="num">{soles(i.precioUnit)}</td><td className="num">{soles(i.cantidad * i.precioUnit)}</td></tr>
              })}
            </tbody>
          </table>
        </div>
        <div className="totales">
          <div><span>Subtotal</span><span>{soles(subtotal(p.items))}</span></div>
          {p.descuento > 0 && <div><span>Descuento</span><span>− {soles(p.descuento)}</span></div>}
          <div className="total"><span>Total</span><span>{soles(totalProforma(p))}</span></div>
          <small className="texto-sec" style={{ textAlign: 'right' }}>Precios con IGV incluido</small>
        </div>
        {p.notas && <p><b>Condiciones:</b> {p.notas}</p>}
        <p className="texto-sec" style={{ fontSize: 12, marginTop: 30 }}>Documento referencial sin valor tributario. Los precios están sujetos a disponibilidad de stock al momento de la compra. El comprobante de pago se emite a través de SUNAT.</p>
      </article>
    </>
  )
}
