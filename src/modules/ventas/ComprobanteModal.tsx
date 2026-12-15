import { useState } from 'react'
import { Campo, Modal } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import type { Venta } from '../../core/types'

/** Edita el comprobante SUNAT, el único dato de una venta que puede cambiar después de registrarla. */
export function ComprobanteModal({ venta, onClose }: { venta: Venta; onClose: () => void }) {
  const { ejecutar } = useApp()
  const [comp, setComp] = useState(venta.comprobanteSunat)
  const guardar = async () => {
    if (await ejecutar((a) => a.actualizarComprobante(venta.id, comp), 'Comprobante actualizado.')) onClose()
  }
  return (
    <Modal titulo={`Editar venta ${venta.numero}`} onClose={onClose}
      pie={<><button className="btn borde" onClick={onClose}>Cancelar</button><button className="btn" onClick={guardar}>Guardar</button></>}>
      <Campo label="Comprobante SUNAT (serie y número)" ayuda="El sistema no emite comprobantes; solo guarda la referencia de la boleta o factura emitida en SUNAT.">
        <input className="input" value={comp} onChange={(e) => setComp(e.target.value)} placeholder="B001-000123" />
      </Campo>
      <p className="texto-sec" style={{ marginBottom: 0 }}>Los productos, montos y pagos no se editan: si hay un error, el administrador anula la venta y se registra de nuevo.</p>
    </Modal>
  )
}
