import { useMemo, useState } from 'react'
import { StockBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Badge, Campo, Kpi, Modal, Segmentado, Tabla, TituloPagina } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { fechaHora, normalizar, soles } from '../../core/format'
import type { MovimientoInventario, Producto, TipoMovimiento } from '../../core/types'
import { stockBajo } from '../../services/productos'

const TIPOS: Record<TipoMovimiento, { t: string; tono: 'ok' | 'err' | 'info' | 'warn' | 'gris' }> = {
  ENTRADA: { t: 'Entrada', tono: 'ok' },
  SALIDA: { t: 'Salida', tono: 'err' },
  AJUSTE: { t: 'Ajuste', tono: 'warn' },
  VENTA: { t: 'Venta', tono: 'info' },
  ANULACION: { t: 'Anulación', tono: 'gris' },
}

export default function Inventario() {
  const { db } = useApp()
  const n = nombreDe(db)
  const [tab, setTab] = useState<'stock' | 'kardex'>('stock')
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useState<'todos' | 'bajo' | 'agotado'>('todos')
  const [prodKardex, setProdKardex] = useState('')
  const [mov, setMov] = useState<Producto | null>(null)

  const productos = useMemo(() => {
    const t = normalizar(q.trim())
    return db.productos
      .filter((p) => !t || normalizar(`${p.nombre} ${p.codigo} ${p.categoria}`).includes(t))
      .filter((p) => filtro === 'todos' || (filtro === 'agotado' ? p.stock === 0 : p.stock <= p.stockMinimo))
      .sort((a, b) => a.stock - a.stockMinimo - (b.stock - b.stockMinimo))
  }, [db.productos, q, filtro])
  const movs = useMemo(() => db.movimientos.filter((m) => !prodKardex || m.productoId === prodKardex).sort((a, b) => b.fecha.localeCompare(a.fecha)), [db.movimientos, prodKardex])
  const valorizado = db.productos.reduce((s, p) => s + p.stock * p.precio, 0)

  return (
    <>
      <Migas items={[{ etiqueta: 'Inventario' }]} />
      <TituloPagina titulo="Inventario" sub="Control de stock de muebles terminados de catálogo. Las operaciones físicas de almacén están fuera del alcance." />
      <div className="grid grid-4 mb">
        <Kpi etiqueta="Productos activos" valor={db.productos.filter((p) => p.activo).length} />
        <Kpi etiqueta="Unidades en stock" tono="celeste" valor={db.productos.reduce((s, p) => s + p.stock, 0)} />
        <Kpi etiqueta="Stock bajo / agotado" tono="rojo" valor={`${stockBajo(db).length} / ${db.productos.filter((p) => p.stock === 0).length}`} />
        <Kpi etiqueta="Valorizado a precio de venta" tono="gris" valor={soles(valorizado)} />
      </div>
      <Segmentado valor={tab} onChange={setTab} opciones={[{ id: 'stock', etiqueta: 'Stock actual' }, { id: 'kardex', etiqueta: 'Movimientos (kardex)' }]} />

      {tab === 'stock' && (
        <>
          <div className="filtros mt">
            <Campo label="Buscar" className="crece"><div className="input-busqueda"><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Producto, código o categoría" /><Icon name="search" size={16} /></div></Campo>
            <Campo label="Mostrar">
              <select className="select" value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)}>
                <option value="todos">Todos</option><option value="bajo">Stock bajo o agotado</option><option value="agotado">Solo agotados</option>
              </select>
            </Campo>
          </div>
          <Tabla filas={productos} clave={(p) => p.id} etiqueta="productos"
            columnas={[
              { titulo: 'Código', celda: (p) => p.codigo },
              { titulo: 'Producto', celda: (p) => <><b>{p.nombre}</b>{!p.activo && <> <Badge tono="gris">Inactivo</Badge></>}</> },
              { titulo: 'Categoría', celda: (p) => p.categoria },
              { titulo: 'Stock mín.', clase: 'num', celda: (p) => p.stockMinimo },
              { titulo: 'Stock', clase: 'num', celda: (p) => <b>{p.stock}</b> },
              { titulo: 'Estado', celda: (p) => <StockBadge p={p} /> },
              { titulo: '', clase: 'acc', celda: (p) => <span className="fila" style={{ justifyContent: 'flex-end' }}>
                <button className="btn texto chico" onClick={() => { setProdKardex(p.id); setTab('kardex') }}>Kardex</button>
                <button className="btn azul chico" onClick={() => setMov(p)}>Movimiento</button></span> },
            ]} />
        </>
      )}

      {tab === 'kardex' && (
        <>
          <div className="filtros mt">
            <Campo label="Producto" className="crece">
              <select className="select" value={prodKardex} onChange={(e) => setProdKardex(e.target.value)}>
                <option value="">Todos los productos</option>
                {db.productos.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.nombre}</option>)}
              </select>
            </Campo>
          </div>
          <Tabla<MovimientoInventario> filas={movs} clave={(m) => m.id} etiqueta="movimientos" porPagina={15}
            columnas={[
              { titulo: 'Fecha', celda: (m) => fechaHora(m.fecha) },
              { titulo: 'Producto', celda: (m) => n.producto(m.productoId) },
              { titulo: 'Tipo', celda: (m) => <Badge tono={TIPOS[m.tipo].tono}>{TIPOS[m.tipo].t}</Badge> },
              { titulo: 'Motivo', celda: (m) => m.motivo },
              { titulo: 'Usuario', celda: (m) => n.usuario(m.usuarioId) },
              { titulo: 'Cantidad', clase: 'num', celda: (m) => <b style={{ color: m.cantidad < 0 ? 'var(--err)' : 'var(--ok)' }}>{m.cantidad > 0 ? '+' : ''}{m.cantidad}</b> },
              { titulo: 'Saldo', clase: 'num', celda: (m) => m.stockResultante },
            ]} />
        </>
      )}
      {mov && <MovimientoModal producto={mov} onClose={() => setMov(null)} />}
    </>
  )
}

function MovimientoModal({ producto, onClose }: { producto: Producto; onClose: () => void }) {
  const { ejecutar } = useApp()
  const [tipo, setTipo] = useState<'ENTRADA' | 'SALIDA' | 'AJUSTE'>('ENTRADA')
  const [cantidad, setCantidad] = useState(tipo === 'AJUSTE' ? producto.stock : 1)
  const [motivo, setMotivo] = useState('')
  const resultante = tipo === 'ENTRADA' ? producto.stock + cantidad : tipo === 'SALIDA' ? producto.stock - cantidad : cantidad
  const guardar = async () => { if (await ejecutar((a) => a.ajustarStock({ productoId: producto.id, tipo, cantidad, motivo }), 'Movimiento registrado.')) onClose() }
  return (
    <Modal titulo={`Movimiento · ${producto.nombre}`} onClose={onClose}
      pie={<><button className="btn borde" onClick={onClose}>Cancelar</button><button className="btn" onClick={guardar}>Registrar</button></>}>
      <div className="opciones-radio mb">
        {([['ENTRADA', 'Entrada', 'Ingreso desde fábrica'], ['SALIDA', 'Salida', 'Merma, muestra, traslado'], ['AJUSTE', 'Ajuste', 'Según conteo físico']] as const).map(([k, t, s]) => (
          <label key={k} className={`opcion ${tipo === k ? 'activo' : ''}`}>
            <input type="radio" checked={tipo === k} onChange={() => { setTipo(k); setCantidad(k === 'AJUSTE' ? producto.stock : 1) }} />
            <span><b>{t}</b><small>{s}</small></span>
          </label>
        ))}
      </div>
      <div className="form-grid">
        <Campo label={tipo === 'AJUSTE' ? 'Stock contado' : 'Cantidad'} req><input className="input" type="number" min={0} value={cantidad} onChange={(e) => setCantidad(Math.max(0, Math.floor(+e.target.value)))} /></Campo>
        <Campo label="Stock resultante"><input className="input" value={`${producto.stock} → ${resultante}`} readOnly /></Campo>
        <Campo label="Motivo" req className="full"><input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: Lote recibido de fábrica" /></Campo>
      </div>
    </Modal>
  )
}
