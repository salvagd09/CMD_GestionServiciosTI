import { useMemo, useState } from 'react'
import { EstadoProformaBadge } from '../../components/estados'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { CanalTag, Campo, Tabla, TituloPagina } from '../../components/ui'
import { nombreDe, useApp } from '../../core/AppContext'
import { fecha, normalizar, soles } from '../../core/format'
import { Link } from '../../core/router'
import type { EstadoProforma } from '../../core/types'
import { estadoProforma, totalProforma } from '../../services/documentos'

export default function Proformas() {
  const { db, user, puede } = useApp()
  const n = nombreDe(db)
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState<EstadoProforma | ''>('')
  const [mias, setMias] = useState(!puede('ventas.supervisar'))
  const filas = useMemo(() => {
    const t = normalizar(q.trim())
    return db.proformas
      .filter((p) => (!estado || estadoProforma(p) === estado) && (!mias || p.vendedorId === user!.id))
      .filter((p) => !t || normalizar(`${p.numero} ${n.cliente(p.clienteId)}`).includes(t))
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [db, q, estado, mias, user, n])

  return (
    <>
      <Migas items={[{ etiqueta: 'Proformas' }]} />
      <TituloPagina titulo="Proformas" sub="Referencias comerciales de productos de catálogo para canales directos. No generan movimientos de inventario."
        acciones={puede('proformas.generar') && <Link className="btn" to="/proformas/nueva"><Icon name="plus" size={15} /> Generar proforma</Link>} />
      <div className="filtros">
        <Campo label="Buscar" className="crece"><div className="input-busqueda"><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N.° o cliente" /><Icon name="search" size={16} /></div></Campo>
        <Campo label="Estado">
          <select className="select" value={estado} onChange={(e) => setEstado(e.target.value as EstadoProforma | '')}>
            <option value="">Todos</option><option value="VIGENTE">Vigente</option><option value="CONVERTIDA">Convertida</option><option value="VENCIDA">Vencida</option><option value="ANULADA">Anulada</option>
          </select>
        </Campo>
        {user!.rol === 'VENDEDOR' && <label className="check" style={{ paddingBottom: 10 }}><input type="checkbox" checked={mias} onChange={(e) => setMias(e.target.checked)} /> Solo mis proformas</label>}
      </div>
      <Tabla filas={filas} clave={(p) => p.id} etiqueta="proformas"
        columnas={[
          { titulo: 'N.°', celda: (p) => <Link to={`/proformas/${p.id}`}><b>{p.numero}</b></Link> },
          { titulo: 'Fecha', celda: (p) => fecha(p.fecha) },
          { titulo: 'Cliente', celda: (p) => n.cliente(p.clienteId) },
          { titulo: 'Canal', celda: (p) => <CanalTag canal={p.canal} /> },
          { titulo: 'Vendedor', celda: (p) => n.usuario(p.vendedorId) },
          { titulo: 'Ítems', clase: 'num', celda: (p) => p.items.reduce((s, i) => s + i.cantidad, 0) },
          { titulo: 'Estado', celda: (p) => <EstadoProformaBadge e={estadoProforma(p)} /> },
          { titulo: 'Total', clase: 'num', celda: (p) => <b>{soles(totalProforma(p))}</b> },
          { titulo: '', clase: 'acc', celda: (p) => <Link className="btn-ico" to={`/proformas/${p.id}`} aria-label="Ver"><Icon name="eye" size={15} /></Link> },
        ]} />
    </>
  )
}
