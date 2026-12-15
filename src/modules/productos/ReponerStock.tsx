import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Campo, Modal } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import type { Producto } from '../../core/types'

/** Botón "Reponer stock": lo ven quienes tienen el permiso inventario.reponer (vendedores y administrador). */
export function BotonReponer({ producto, chico, corto, onClick }: { producto: Producto; chico?: boolean; corto?: boolean; onClick: (p: Producto) => void }) {
  const { puede } = useApp()
  if (!puede('inventario.reponer')) return null
  return (
    <button className={`btn borde hover-rojo ${chico ? 'chico' : ''}`} onClick={() => onClick(producto)} title="Registrar la llegada de stock nuevo"
      aria-label={`Reponer stock de ${producto.nombre}`} style={{ whiteSpace: 'nowrap' }}>
      <Icon name="box" size={14} /> {corto ? 'Reponer' : 'Reponer stock'}
    </button>
  )
}

/** Registra una ENTRADA de inventario cuando llega mercadería nueva (queda en el kardex y en la auditoría). */
export function ReponerStockModal({ producto, onClose }: { producto: Producto; onClose: () => void }) {
  const { ejecutar } = useApp()
  const [cantidad, setCantidad] = useState(1)
  const [motivo, setMotivo] = useState('Lote recibido de fábrica')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    setGuardando(true)
    const ok = await ejecutar((a) => a.reponerStock({ productoId: producto.id, cantidad, motivo }), `Stock repuesto: +${cantidad} ${producto.nombre}.`)
    setGuardando(false)
    if (ok) onClose()
  }
  return (
    <Modal titulo={`Reponer stock · ${producto.nombre}`} onClose={onClose}
      pie={<><button className="btn borde" onClick={onClose}>Cancelar</button><button className="btn" onClick={guardar} disabled={guardando}>{guardando ? 'Registrando…' : 'Registrar reposición'}</button></>}>
      <p className="texto-sec" style={{ marginTop: 0 }}>{producto.codigo} · {producto.categoria} · {producto.color}</p>
      <div className="form-grid">
        <Campo label="Cantidad recibida" req>
          <input className="input" type="number" min={1} step={1} value={cantidad} autoFocus
            onChange={(e) => setCantidad(Math.max(0, Math.floor(+e.target.value)))} />
        </Campo>
        <Campo label="Stock resultante"><input className="input" value={`${producto.stock} → ${producto.stock + cantidad}`} readOnly /></Campo>
        <Campo label="Motivo o guía de remisión" req className="full" ayuda="Queda registrado en el kardex con tu usuario, la fecha y la hora.">
          <input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: Lote de fábrica, guía 001-000123" />
        </Campo>
      </div>
    </Modal>
  )
}
