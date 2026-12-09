import { useEffect, useRef, useState } from 'react'
import { nombreDe, useApp } from '../core/AppContext'
import { soles } from '../core/format'
import { Link, useRoute } from '../core/router'
import { Icon } from './Icon'

const MAXIMO_EN_LISTA = 6

/**
 * Campana de notificaciones: muestra un contador con los recordatorios de cobro abiertos
 * (los genera el backend cada mañana). El vendedor ve los suyos y el administrador los de toda la empresa.
 */
export function Notificaciones() {
  const { db, modo } = useApp()
  const { path } = useRoute()
  const [abierto, setAbierto] = useState(false)
  const [rutaPrevia, setRutaPrevia] = useState(path)
  const ref = useRef<HTMLDivElement>(null)
  if (rutaPrevia !== path) { setRutaPrevia(path); setAbierto(false) }

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])

  // Los recordatorios solo existen con Supabase (los crea el backend)
  if (modo !== 'supabase' && !db.recordatorios) return null

  const n = nombreDe(db)
  const recordatorios = [...(db.recordatorios ?? [])].sort((a, b) => b.diasPendiente - a.diasPendiente)
  const total = recordatorios.length
  const totalSaldo = recordatorios.reduce((s, r) => s + r.saldo, 0)
  const etiqueta = total === 0 ? 'Notificaciones: sin recordatorios' : `Notificaciones: ${total} ${total === 1 ? 'recordatorio' : 'recordatorios'} de cobro`

  return (
    <div className="notificaciones" ref={ref}>
      <button className="campana" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} aria-label={etiqueta} title={etiqueta}>
        <Icon name="bell" size={20} />
        {total > 0 && <span className="campana-contador" aria-hidden="true">{total > 99 ? '99+' : total}</span>}
      </button>
      {abierto && (
        <div className="menu-notificaciones" role="dialog" aria-label="Recordatorios de cobro">
          <div className="cab">
            <b>Recordatorios de cobro</b>
            {total > 0 && <small>{total} {total === 1 ? 'venta' : 'ventas'} · {soles(totalSaldo)} por cobrar</small>}
          </div>
          {total === 0 ? (
            <p className="vacio"><Icon name="check" size={16} /> No hay saldos pendientes por recordar.</p>
          ) : (
            <ul>
              {recordatorios.slice(0, MAXIMO_EN_LISTA).map((r) => {
                const v = db.ventas.find((x) => x.id === r.ventaId)
                return (
                  <li key={r.id}>
                    <Link to={`/ventas/${r.ventaId}`}>
                      <span className="icono"><Icon name="wallet" size={16} /></span>
                      <span className="texto">
                        <b>{v?.numero ?? 'Venta'} · {v ? n.cliente(v.clienteId) : '—'}</b>
                        <small>Saldo <strong>{soles(r.saldo)}</strong> · {r.diasPendiente} {r.diasPendiente === 1 ? 'día' : 'días'} pendiente</small>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          <Link to="/pagos?vista=recordatorios" className="pie-notif">
            {total > MAXIMO_EN_LISTA ? `Ver los ${total} recordatorios` : 'Ver en Pagos y saldos'} <Icon name="arrowRight" size={14} />
          </Link>
        </div>
      )}
    </div>
  )
}
