// Selección de productos de catálogo con consulta de stock en tiempo real
import { useMemo, useState } from 'react'
import { useApp } from '../core/AppContext'
import { normalizar, round2, soles } from '../core/format'
import type { ItemCatalogo } from '../core/types'
import { subtotal } from '../services/ventas'
import { StockBadge } from './estados'
import { Icon } from './Icon'

export function ItemsEditor({ items, onChange, descuento, onDescuento, validarStock }: {
  items: ItemCatalogo[]; onChange: (i: ItemCatalogo[]) => void; descuento: number; onDescuento: (n: number) => void; validarStock: boolean
}) {
  const { db } = useApp()
  const [q, setQ] = useState('')
  const opciones = useMemo(() => {
    const t = normalizar(q.trim())
    return db.productos.filter((p) => p.activo && (!t || normalizar(`${p.nombre} ${p.codigo} ${p.categoria}`).includes(t))).slice(0, 8)
  }, [q, db.productos])

  const agregar = (id: string) => {
    const p = db.productos.find((x) => x.id === id)!
    const ex = items.find((i) => i.productoId === id)
    onChange(ex ? items.map((i) => (i.productoId === id ? { ...i, cantidad: i.cantidad + 1 } : i)) : [...items, { productoId: id, cantidad: 1, precioUnit: p.precio }])
    setQ('')
  }
  const upd = (id: string, k: 'cantidad' | 'precioUnit', v: number) => onChange(items.map((i) => (i.productoId === id ? { ...i, [k]: v } : i)))
  const sub = subtotal(items)

  return (
    <div>
      <div style={{ position: 'relative' }}>
        <div className="input-busqueda">
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto del catálogo por nombre, código o categoría…" />
          <Icon name="search" size={16} />
        </div>
        {q.trim() && (
          <div className="resultados-busqueda" style={{ left: 0, right: 'auto', width: '100%' }}>
            {opciones.length === 0 && <p className="texto-sec" style={{ padding: '10px 14px', margin: 0 }}>Sin coincidencias en el catálogo.</p>}
            {opciones.map((p) => (
              <a key={p.id} href="#" onClick={(e) => { e.preventDefault(); agregar(p.id) }} className="fila entre">
                <span>{p.nombre}<small>{p.codigo} · {soles(p.precio)}</small></span>
                <StockBadge p={p} />
              </a>
            ))}
          </div>
        )}
      </div>

      <div className="tabla-wrap" style={{ marginTop: 14 }}>
        <table className="tabla">
          <thead><tr><th>Producto</th><th>Stock</th><th className="num">Cantidad</th><th className="num">Precio unit.</th><th className="num">Importe</th><th /></tr></thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={6} className="texto-sec" style={{ textAlign: 'center', padding: 26 }}>Busca y agrega productos del catálogo.</td></tr>}
            {items.map((i) => {
              const p = db.productos.find((x) => x.id === i.productoId)!
              const falta = validarStock && i.cantidad > p.stock
              return (
                <tr key={i.productoId}>
                  <td><b>{p.nombre}</b><br /><small className="texto-sec">{p.codigo} · {p.color}</small></td>
                  <td><StockBadge p={p} />{falta && <div style={{ color: 'var(--err)', fontSize: 12, marginTop: 4 }}>Supera el stock</div>}</td>
                  <td className="num"><input className="input" style={{ width: 80, textAlign: 'right' }} type="number" min={1} value={i.cantidad} onChange={(e) => upd(i.productoId, 'cantidad', Math.max(1, Math.floor(+e.target.value || 1)))} aria-label="Cantidad" /></td>
                  <td className="num"><input className="input" style={{ width: 110, textAlign: 'right' }} type="number" min={0} step="0.01" value={i.precioUnit} onChange={(e) => upd(i.productoId, 'precioUnit', Math.max(0, +e.target.value))} aria-label="Precio unitario" /></td>
                  <td className="num"><b>{soles(round2(i.cantidad * i.precioUnit))}</b></td>
                  <td className="acc"><button type="button" className="btn-ico" onClick={() => onChange(items.filter((x) => x.productoId !== i.productoId))} aria-label="Quitar"><Icon name="trash" size={15} /></button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="totales">
        <div><span>Subtotal</span><b>{soles(sub)}</b></div>
        <div className="fila entre"><span>Descuento (S/)</span><input className="input" style={{ width: 120, textAlign: 'right' }} type="number" min={0} step="0.01" value={descuento} onChange={(e) => onDescuento(Math.max(0, +e.target.value))} /></div>
        <div className="total"><span>Total</span><span>{soles(round2(sub - descuento))}</span></div>
        <small className="texto-sec" style={{ textAlign: 'right' }}>Precios con IGV incluido.</small>
      </div>
    </div>
  )
}
