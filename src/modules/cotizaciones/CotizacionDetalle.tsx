import { EstadoCotizacionBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Logo, Migas } from '../../components/Layout'
import { Aviso, TituloPagina, Vacio } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { CANALES, fecha, soles } from '../../core/format'
import { Link } from '../../core/router'
import { cambiarEstadoCotizacion } from '../../services/documentos'

export default function CotizacionDetalle({ id }: { id: string }) {
  const { db, run, puede } = useApp()
  const n = nombreDe(db)
  const ct = db.cotizaciones.find((x) => x.id === id)
  if (!ct) return <Vacio texto="La cotización no existe." />
  const c = db.clientes.find((x) => x.id === ct.clienteId)
  const opera = puede('cotizaciones.generar')
  const enCurso = ct.estado === 'EN_EVALUACION' || ct.estado === 'ACEPTADA'

  return (
    <>
      <Migas items={[{ etiqueta: 'Cotizaciones a medida', to: '/cotizaciones' }, { etiqueta: ct.numero }]} />
      <TituloPagina titulo={`Cotización ${ct.numero}`} sub={<EstadoCotizacionBadge e={ct.estado} />}
        acciones={<>
          {opera && ct.estado === 'EN_EVALUACION' && <>
            <Link className="btn borde" to={`/cotizaciones/${ct.id}/editar`}><Icon name="edit" size={15} /> Editar</Link>
            <button className="btn borde" onClick={() => run((d, x) => cambiarEstadoCotizacion(d, x, ct.id, 'RECHAZADA'), 'Cotización marcada como rechazada.')}>Rechazada</button>
            <button className="btn azul" onClick={() => run((d, x) => cambiarEstadoCotizacion(d, x, ct.id, 'ACEPTADA'), 'Cotización aceptada por el cliente.')}>Aceptada</button>
          </>}
          <button className="btn borde" onClick={() => print()}><Icon name="print" size={15} /> Imprimir / PDF</button>
          {puede('ventas.registrar') && enCurso && <Link className="btn" to={`/ventas/nueva?cotizacion=${ct.id}`}><Icon name="cart" size={15} /> Convertir en venta</Link>}
        </>} />
      {ct.ventaId && <div className="no-print"><Aviso tono="ok" titulo="Cotización convertida en venta"><Link to={`/ventas/${ct.ventaId}`}>Ver venta {db.ventas.find((v) => v.id === ct.ventaId)?.numero}</Link></Aviso></div>}

      <article className="documento">
        <div className="doc-cab">
          <div className="fila" style={{ gap: 16, alignItems: 'flex-start' }}>
            <Logo alto={54} />
            <div>
              <b style={{ fontFamily: 'var(--font-titulo)', fontSize: 16 }}>{db.empresa.razonSocial}</b><br />
              <small className="texto-sec">RUC {db.empresa.ruc}<br />{db.empresa.direccion}<br />Tel. {db.empresa.telefono}</small>
            </div>
          </div>
          <div className="doc-num"><small>COTIZACIÓN A MEDIDA</small><b>{ct.numero}</b><small>{fecha(ct.fecha)}</small></div>
        </div>
        <div className="grid grid-2 mb">
          <dl className="dl" style={{ gridTemplateColumns: '110px 1fr' }}>
            <dt>Cliente</dt><dd><Link to={`/clientes/${ct.clienteId}`}>{c?.nombre}</Link></dd>
            <dt>{c?.tipoDoc}</dt><dd>{c?.numDoc}</dd>
            <dt>Teléfono</dt><dd>{c?.telefono}</dd>
          </dl>
          <dl className="dl" style={{ gridTemplateColumns: '110px 1fr' }}>
            <dt>Vendedor</dt><dd>{n.usuario(ct.vendedorId)}</dd>
            <dt>Canal</dt><dd>{CANALES[ct.canal]}</dd>
            <dt>Plazo</dt><dd>{ct.plazoEntregaDias} días desde la confirmación</dd>
          </dl>
        </div>

        <h3 style={{ textTransform: 'uppercase', fontSize: 16, marginBottom: 12 }}>{ct.tipoMueble}</h3>
        <div className="grid grid-2">
          <dl className="dl">
            <dt>Descripción</dt><dd>{ct.descripcion || '—'}</dd>
            <dt>Material</dt><dd>{ct.material}</dd>
            <dt>Color / acabado</dt><dd>{ct.color || '—'}</dd>
            <dt>Especificaciones</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{ct.especificaciones || '—'}</dd>
          </dl>
          <Croquis ancho={ct.ancho} alto={ct.alto} prof={ct.profundidad} />
        </div>
        <div className="totales">
          <div className="total"><span>Precio acordado</span><span>{soles(ct.precioAcordado)}</span></div>
          <small className="texto-sec" style={{ textAlign: 'right' }}>Incluye IGV</small>
        </div>
        <p className="texto-sec" style={{ fontSize: 12, marginTop: 30 }}>Cotización referencial de mueble personalizado. No afecta el stock de muebles terminados. El comprobante de pago se emite a través de SUNAT.</p>
      </article>
    </>
  )
}

/** Croquis simple con las medidas en centímetros. */
function Croquis({ ancho, alto, prof }: { ancho: number; alto: number; prof: number }) {
  const max = Math.max(ancho, alto)
  const w = (ancho / max) * 200
  const h = (alto / max) * 200
  const d = Math.min(40, (prof / max) * 200 * 0.5)
  const x = 50
  const y = 30 + d
  return (
    <svg viewBox="0 0 320 290" style={{ width: '100%', maxWidth: 320 }} role="img" aria-label={`Medidas ${ancho} por ${alto} por ${prof} centímetros`}>
      <g fill="none" stroke="var(--logo-azul)" strokeWidth="1.5">
        <rect x={x} y={y} width={w} height={h} fill="#f3f7fb" />
        <path d={`M${x},${y} l${d},${-d} h${w} v${h} l${-d},${d}`} />
        <path d={`M${x + w},${y} l${d},${-d}`} />
      </g>
      <g fill="var(--texto-2)" fontSize="12" fontFamily="var(--font-texto)" fontWeight="700">
        <text x={x + w / 2} y={y + h + 20} textAnchor="middle">{ancho} cm (ancho)</text>
        <text x={x - 10} y={y + h / 2} textAnchor="middle" transform={`rotate(-90 ${x - 10} ${y + h / 2})`}>{alto} cm (alto)</text>
        <text x={x + w + d + 6} y={y - d / 2 + 4}>{prof} cm</text>
      </g>
    </svg>
  )
}
