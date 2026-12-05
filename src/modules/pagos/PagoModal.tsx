import { useState } from 'react'
import { Aviso, Campo, Modal } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { METODOS, round2, soles } from '../../core/format'
import type { MetodoPago, Venta } from '../../core/types'
import { abonoRequerido, pagado, porValidar, registrarPago, validarPago } from '../../services/ventas'

export function RegistrarPagoModal({ venta, onClose }: { venta: Venta; onClose: () => void }) {
  const { run } = useApp()
  const pendiente = round2(venta.total - pagado(venta) - porValidar(venta))
  const esWeb = venta.canal === 'WEB'
  const puedeContraEntrega = esWeb && venta.estado === 'CONFIRMADA' && venta.destino === 'LIMA'
  const faltaAbono = esWeb && venta.estado === 'PENDIENTE' ? round2(Math.max(0, abonoRequerido(venta) - pagado(venta) - porValidar(venta))) : 0
  const [contraEntrega, setContraEntrega] = useState(puedeContraEntrega)
  const [monto, setMonto] = useState(faltaAbono || pendiente)
  const [metodo, setMetodo] = useState<MetodoPago>(puedeContraEntrega ? 'EFECTIVO' : esWeb ? 'TRANSFERENCIA' : 'EFECTIVO')
  const [op, setOp] = useState('')
  const [obs, setObs] = useState('')

  const guardar = () => {
    const ok = run((db, ctx) => registrarPago(db, ctx, venta.id, { monto, metodo, nroOperacion: op, observacion: obs, contraEntrega }),
      esWeb && !contraEntrega ? 'Pago registrado. Queda por validar.' : 'Pago registrado.')
    if (ok) onClose()
  }
  return (
    <Modal titulo={`Registrar pago · ${venta.numero}`} onClose={onClose}
      pie={<><button className="btn borde" onClick={onClose}>Cancelar</button><button className="btn" onClick={guardar} disabled={pendiente <= 0}>Registrar</button></>}>
      <div className="grid grid-3 mb" style={{ gap: 12 }}>
        <div><small className="texto-sec">TOTAL</small><br /><b>{soles(venta.total)}</b></div>
        <div><small className="texto-sec">PAGADO (VALIDADO)</small><br /><b>{soles(pagado(venta))}</b></div>
        <div><small className="texto-sec">PENDIENTE</small><br /><b style={{ color: 'var(--rojo)' }}>{soles(pendiente)}</b></div>
      </div>
      {faltaAbono > 0 && <Aviso titulo={`Falta ${soles(faltaAbono)} para completar el abono exigido`}>El pedido se confirmará cuando el abono validado alcance el {venta.destino === 'LIMA' ? '80' : '100'} %.</Aviso>}
      {puedeContraEntrega && (
        <label className="check mb"><input type="checkbox" checked={contraEntrega} onChange={(e) => setContraEntrega(e.target.checked)} /> Saldo del 20 % cobrado contra entrega (se valida al registrar)</label>
      )}
      <div className="form-grid">
        <Campo label="Monto (S/)" req><input className="input" type="number" min={0} step="0.01" value={monto} onChange={(e) => setMonto(+e.target.value)} /></Campo>
        <Campo label="Método" req>
          <select className="select" value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)}>
            {Object.entries(METODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Campo>
        <Campo label="N.° de operación"><input className="input" value={op} onChange={(e) => setOp(e.target.value)} /></Campo>
        <Campo label="Observación"><input className="input" value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
      </div>
    </Modal>
  )
}

export function ValidarPagoModal({ venta, pagoId, onClose }: { venta: Venta; pagoId: string; onClose: () => void }) {
  const { run, notify } = useApp()
  const p = venta.pagos.find((x) => x.id === pagoId)!
  const [obs, setObs] = useState('')
  const req = abonoRequerido(venta)
  const tras = round2(pagado(venta) + p.monto)
  const decidir = (aprobar: boolean) => {
    const r = run((db, ctx) => validarPago(db, ctx, venta.id, pagoId, aprobar, obs))
    if (r && typeof r === 'object') {
      notify(!aprobar ? 'Abono rechazado. La solicitud se mantiene pendiente.' : r.confirmada ? 'Abono validado: pedido confirmado y stock descontado.' : 'Abono validado.', aprobar ? 'ok' : 'info')
      onClose()
    }
  }

  return (
    <Modal titulo={`Validar abono · ${venta.numero}`} onClose={onClose}
      pie={<><button className="btn borde" onClick={() => decidir(false)}>Rechazar</button><button className="btn verde" onClick={() => decidir(true)}>Validar abono</button></>}>
      <p>Verifica en el estado de cuenta o aplicativo que el abono fue recibido antes de validarlo.</p>
      <dl className="dl mb">
        <dt>Monto</dt><dd>{soles(p.monto)}</dd>
        <dt>Método</dt><dd>{METODOS[p.metodo]}</dd>
        <dt>N.° de operación</dt><dd>{p.nroOperacion || '—'}</dd>
        <dt>Destino</dt><dd>{venta.destino === 'LIMA' ? 'Lima (abono 80 %)' : 'Provincia (abono 100 %)'}</dd>
        <dt>Abono exigido</dt><dd>{soles(req)}</dd>
      </dl>
      {venta.estado === 'PENDIENTE' && (tras >= req - 0.009
        ? <Aviso tono="ok" titulo="Con este abono el pedido quedará confirmado">Se registrará la venta efectiva y se descontará el stock del catálogo.</Aviso>
        : <Aviso tono="warn" titulo="El abono no alcanza el mínimo exigido">Faltarán {soles(round2(req - tras))}; la solicitud seguirá pendiente.</Aviso>)}
      <Campo label="Observación"><input className="input" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ej.: verificado en BCP" /></Campo>
    </Modal>
  )
}
