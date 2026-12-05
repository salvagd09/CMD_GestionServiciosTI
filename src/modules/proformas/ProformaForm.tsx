import { useState } from 'react'
import { ItemsEditor } from '../../components/ItemsEditor'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Caja, Campo, TituloPagina } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { CANALES, CANALES_DIRECTOS } from '../../core/format'
import { navigate, useRoute } from '../../core/router'
import type { CanalDirecto, ItemCatalogo } from '../../core/types'
import { crearProforma } from '../../services/documentos'
import { SelectorCliente } from '../clientes/ClienteForm'

export default function ProformaForm() {
  const { db, run } = useApp()
  const { query } = useRoute()
  const prod = db.productos.find((p) => p.id === query.get('producto'))
  const [clienteId, setClienteId] = useState(query.get('cliente') ?? '')
  const [canal, setCanal] = useState<CanalDirecto>('TIENDA')
  const [items, setItems] = useState<ItemCatalogo[]>(prod ? [{ productoId: prod.id, cantidad: 1, precioUnit: prod.precio }] : [])
  const [descuento, setDescuento] = useState(0)
  const [validez, setValidez] = useState(7)
  const [notas, setNotas] = useState('')

  const guardar = () => {
    const id = run((d, c) => crearProforma(d, c, { clienteId, canal, items, descuento, validezDias: validez, notas }), 'Proforma generada.')
    if (typeof id === 'string') navigate(`/proformas/${id}`)
  }
  return (
    <>
      <Migas items={[{ etiqueta: 'Proformas', to: '/proformas' }, { etiqueta: 'Generar proforma' }]} />
      <TituloPagina titulo="Generar proforma" sub="Documento referencial con precios de catálogo. No reserva ni descuenta stock."
        acciones={<><button className="btn borde" onClick={() => history.back()}>Cancelar</button><button className="btn" onClick={guardar}><Icon name="check" size={15} /> Generar</button></>} />
      <div className="grid">
        <Caja titulo="Cliente y canal" chico>
          <div className="form-grid">
            <div className="full"><SelectorCliente valor={clienteId} onChange={setClienteId} /></div>
            <Campo label="Canal de atención" req>
              <select className="select" value={canal} onChange={(e) => setCanal(e.target.value as CanalDirecto)}>
                {CANALES_DIRECTOS.map((c) => <option key={c} value={c}>{CANALES[c]}</option>)}
              </select>
            </Campo>
            <Campo label="Validez (días)" req><input className="input" type="number" min={1} max={60} value={validez} onChange={(e) => setValidez(+e.target.value)} /></Campo>
          </div>
        </Caja>
        <Caja titulo="Productos de catálogo" chico>
          <ItemsEditor items={items} onChange={setItems} descuento={descuento} onDescuento={setDescuento} validarStock={false} />
        </Caja>
        <Caja titulo="Condiciones y notas" chico>
          <textarea className="textarea" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej.: Precio incluye armado en Lima. Delivery a coordinar." />
        </Caja>
      </div>
    </>
  )
}
