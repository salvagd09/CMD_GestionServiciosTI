import { useMemo, useState } from 'react'
import { StockBadge } from '../../components/estados'
import { Icon, iconoCategoria } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Badge, Caja, Campo, Modal, Tabla, TituloPagina, Vacio } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { normalizar, soles } from '../../core/format'
import { Link, navigate, useRoute } from '../../core/router'
import type { Producto } from '../../core/types'
import { cambiarEstadoProducto, categorias, guardarProducto, type ProductoInput } from '../../services/productos'

type Orden = 'nombre' | 'precio-asc' | 'precio-desc' | 'stock'

export default function Catalogo() {
  const { db, puede, run } = useApp()
  const { query } = useRoute()
  const gestiona = puede('productos.gestionar')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [orden, setOrden] = useState<Orden>('nombre')
  const [vista, setVista] = useState<'grid' | 'lista'>('grid')
  const [soloDisp, setSoloDisp] = useState(false)
  const [pagina, setPagina] = useState(1)
  const [editar, setEditar] = useState<Producto | 'nuevo' | null>(null)
  const verId = query.get('ver')
  const ver = db.productos.find((p) => p.id === verId)
  const cats = categorias(db)

  const filas = useMemo(() => {
    const t = normalizar(q.trim())
    const r = db.productos
      .filter((p) => (gestiona || p.activo) && (!cat || p.categoria === cat) && (!soloDisp || p.stock > 0))
      .filter((p) => !t || normalizar(`${p.nombre} ${p.codigo} ${p.color} ${p.categoria}`).includes(t))
    const s = { nombre: (a: Producto, b: Producto) => a.nombre.localeCompare(b.nombre), 'precio-asc': (a: Producto, b: Producto) => a.precio - b.precio, 'precio-desc': (a: Producto, b: Producto) => b.precio - a.precio, stock: (a: Producto, b: Producto) => a.stock - b.stock }[orden]
    return r.sort(s)
  }, [db.productos, q, cat, soloDisp, orden, gestiona])

  const porPag = 12
  const paginas = Math.max(1, Math.ceil(filas.length / porPag))
  const pag = Math.min(pagina, paginas)
  const visibles = filas.slice((pag - 1) * porPag, pag * porPag)

  return (
    <>
      <Migas items={[{ etiqueta: gestiona ? 'Gestión de productos' : 'Catálogo y stock' }]} />
      <div className="con-lateral mt">
        <aside>
          <Caja titulo="Buscar producto">
            <div className="input-busqueda"><input className="input" value={q} onChange={(e) => { setQ(e.target.value); setPagina(1) }} placeholder="Nombre, código o color" /><Icon name="search" size={16} /></div>
            <label className="check mt"><input type="checkbox" checked={soloDisp} onChange={(e) => setSoloDisp(e.target.checked)} /> Solo con stock disponible</label>
          </Caja>
          <Caja titulo="Categorías de productos">
            <ul className="lista-num">
              <li><button className={!cat ? 'activo' : ''} onClick={() => { setCat(''); setPagina(1) }}><span className="num"><Icon name="grid" size={14} /></span>Todas<span className="cuenta">{db.productos.filter((p) => gestiona || p.activo).length}</span></button></li>
              {cats.map((c, i) => (
                <li key={c}><button className={cat === c ? 'activo' : ''} onClick={() => { setCat(c); setPagina(1) }}><span className="num">{i + 1}</span>{c}<span className="cuenta">{db.productos.filter((p) => p.categoria === c && (gestiona || p.activo)).length}</span></button></li>
              ))}
            </ul>
          </Caja>
        </aside>

        <div>
          <TituloPagina titulo={gestiona ? 'Gestión de productos' : 'Catálogo y stock'} sub="Stock actualizado en tiempo real con cada venta confirmada y movimiento de inventario."
            acciones={gestiona && <button className="btn" onClick={() => setEditar('nuevo')}><Icon name="plus" size={15} /> Nuevo producto</button>} />
          <div className="fila entre" style={{ borderBottom: '1px solid var(--borde)', paddingBottom: 14 }}>
            <div className="fila">
              <button className={`btn-ico ${vista === 'grid' ? 'activo' : ''}`} onClick={() => setVista('grid')} aria-label="Cuadrícula"><Icon name="grid" size={16} /></button>
              <button className={`btn-ico ${vista === 'lista' ? 'activo' : ''}`} onClick={() => setVista('lista')} aria-label="Lista"><Icon name="list" size={16} /></button>
            </div>
            <select className="select" style={{ width: 240 }} value={orden} onChange={(e) => setOrden(e.target.value as Orden)} aria-label="Orden">
              <option value="nombre">Orden predeterminado</option>
              <option value="precio-asc">Precio: menor a mayor</option>
              <option value="precio-desc">Precio: mayor a menor</option>
              <option value="stock">Stock: menor primero</option>
            </select>
          </div>

          {vista === 'grid' ? (
            <>
              <div className="tabla-meta">
                <span>{filas.length} productos</span>
                {paginas > 1 && <div className="paginas"><span>Páginas:</span>{Array.from({ length: paginas }, (_, i) => <button key={i} className={pag === i + 1 ? 'activo' : ''} onClick={() => setPagina(i + 1)}>{i + 1}</button>)}</div>}
              </div>
              {visibles.length === 0 ? <Vacio texto="No se encontraron productos." /> : (
                <div className="productos-grid">
                  {visibles.map((p) => (
                    <article key={p.id} className="producto-card" style={{ opacity: p.activo ? 1 : 0.55 }}>
                      <Link to={`/catalogo?ver=${p.id}`} className="img" aria-label={`Ver ${p.nombre}`}>
                        <StockBadge p={p} />
                        <Icon name={iconoCategoria(p.categoria)} size={74} stroke={1.1} />
                      </Link>
                      <div className="cuerpo">
                        <Link to={`/catalogo?ver=${p.id}`} className="nombre">{p.nombre}</Link>
                        <span className="meta">{p.codigo} · {p.categoria}</span>
                        <span className="meta">{p.medidas} · {p.color}</span>
                        <div className="fila entre" style={{ marginTop: 'auto' }}>
                          <span className="precio">{soles(p.precio)}</span>
                          {!p.activo && <Badge tono="gris">Inactivo</Badge>}
                          {gestiona && <button className="btn-ico" onClick={() => setEditar(p)} aria-label="Editar"><Icon name="edit" size={15} /></button>}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : (
            <Tabla filas={filas} clave={(p) => p.id} etiqueta="productos"
              columnas={[
                { titulo: 'Código', celda: (p) => p.codigo },
                { titulo: 'Producto', celda: (p) => <Link to={`/catalogo?ver=${p.id}`}><b>{p.nombre}</b></Link> },
                { titulo: 'Categoría', celda: (p) => p.categoria },
                { titulo: 'Color', celda: (p) => p.color },
                { titulo: 'Precio', clase: 'num', celda: (p) => soles(p.precio) },
                { titulo: 'Stock', celda: (p) => <StockBadge p={p} /> },
                { titulo: 'Estado', celda: (p) => (p.activo ? <Badge tono="ok">Activo</Badge> : <Badge tono="gris">Inactivo</Badge>) },
                ...(gestiona ? [{ titulo: '', clase: 'acc', celda: (p: Producto) => <button className="btn-ico" onClick={() => setEditar(p)} aria-label="Editar"><Icon name="edit" size={15} /></button> }] : []),
              ]} />
          )}
        </div>
      </div>

      {ver && (
        <Modal titulo={ver.nombre} onClose={() => navigate('/catalogo')}
          pie={<>
            {gestiona && <button className="btn borde" onClick={() => run((d, c) => cambiarEstadoProducto(d, c, ver.id), 'Estado actualizado.')}>{ver.activo ? 'Desactivar' : 'Activar'}</button>}
            {gestiona && <button className="btn borde" onClick={() => { navigate('/catalogo'); setEditar(ver) }}>Editar</button>}
            {puede('proformas.generar') && ver.activo && <Link className="btn borde" to={`/proformas/nueva?producto=${ver.id}`}>Generar proforma</Link>}
            {puede('ventas.registrar') && ver.activo && ver.stock > 0 && <Link className="btn" to={`/ventas/nueva?producto=${ver.id}`}>Vender</Link>}
          </>}>
          <div className="grid grid-2">
            <div className="producto-card"><div className="img"><Icon name={iconoCategoria(ver.categoria)} size={110} stroke={1} /></div></div>
            <div>
              <p className="precio" style={{ fontSize: 26, color: 'var(--azul-link)', fontWeight: 700, margin: '0 0 10px' }}>{soles(ver.precio)}</p>
              <StockBadge p={ver} />
              <dl className="dl mt" style={{ gridTemplateColumns: '110px 1fr' }}>
                <dt>Código</dt><dd>{ver.codigo}</dd>
                <dt>Categoría</dt><dd>{ver.categoria}</dd>
                <dt>Medidas</dt><dd>{ver.medidas}</dd>
                <dt>Color</dt><dd>{ver.color}</dd>
                <dt>Stock mín.</dt><dd>{ver.stockMinimo}</dd>
              </dl>
              <p className="texto-sec">{ver.descripcion}</p>
            </div>
          </div>
        </Modal>
      )}
      {editar && <ProductoModal producto={editar === 'nuevo' ? undefined : editar} onClose={() => setEditar(null)} />}
    </>
  )
}

function ProductoModal({ producto, onClose }: { producto?: Producto; onClose: () => void }) {
  const { db, run } = useApp()
  const [f, setF] = useState<ProductoInput>(producto ? { ...producto } : { nombre: '', categoria: '', descripcion: '', medidas: '', color: '', precio: 0, stockMinimo: 2, activo: true, stockInicial: 0 })
  const set = <K extends keyof ProductoInput>(k: K, v: ProductoInput[K]) => setF((x) => ({ ...x, [k]: v }))
  const guardar = () => { if (run((d, c) => guardarProducto(d, c, f), producto ? 'Producto actualizado.' : 'Producto creado.')) onClose() }
  return (
    <Modal titulo={producto ? `Editar ${producto.codigo}` : 'Nuevo producto'} onClose={onClose}
      pie={<><button className="btn borde" onClick={onClose}>Cancelar</button><button className="btn" onClick={guardar}>Guardar</button></>}>
      <div className="form-grid">
        <Campo label="Nombre" req className="full"><input className="input" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} /></Campo>
        <Campo label="Categoría" req>
          <input className="input" list="cats" value={f.categoria} onChange={(e) => set('categoria', e.target.value)} />
          <datalist id="cats">{categorias(db).map((c) => <option key={c} value={c} />)}</datalist>
        </Campo>
        <Campo label="Precio de venta (S/)" req><input className="input" type="number" min={0} step="0.01" value={f.precio} onChange={(e) => set('precio', +e.target.value)} /></Campo>
        <Campo label="Medidas"><input className="input" value={f.medidas} onChange={(e) => set('medidas', e.target.value)} placeholder="120 × 50 × 180 cm" /></Campo>
        <Campo label="Color / acabado"><input className="input" value={f.color} onChange={(e) => set('color', e.target.value)} /></Campo>
        {!producto && <Campo label="Stock inicial"><input className="input" type="number" min={0} value={f.stockInicial} onChange={(e) => set('stockInicial', +e.target.value)} /></Campo>}
        <Campo label="Stock mínimo" ayuda="Se alertará cuando el stock llegue a este nivel."><input className="input" type="number" min={0} value={f.stockMinimo} onChange={(e) => set('stockMinimo', +e.target.value)} /></Campo>
        <Campo label="Descripción" className="full"><textarea className="textarea" value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} /></Campo>
        <label className="check full"><input type="checkbox" checked={f.activo} onChange={(e) => set('activo', e.target.checked)} /> Producto activo (visible en el catálogo)</label>
      </div>
      {producto && <p className="texto-sec">El stock se modifica desde el módulo de Inventario para mantener la trazabilidad de movimientos.</p>}
    </Modal>
  )
}
