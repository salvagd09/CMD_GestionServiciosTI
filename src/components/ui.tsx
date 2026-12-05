// Componentes de presentación reutilizables
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CANALES } from '../core/format'
import type { Canal } from '../core/types'
import { Icon, iconoCanal, type IconName } from './Icon'

export function TituloPagina({ titulo, sub, acciones }: { titulo: string; sub?: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="titulo-pagina">
      <div>
        <h1>{titulo}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {acciones && <div className="acciones">{acciones}</div>}
    </div>
  )
}

export function Caja({ titulo, chico, children, extra, className = '' }: { titulo?: ReactNode; chico?: boolean; children: ReactNode; extra?: ReactNode; className?: string }) {
  return (
    <section className={`caja ${className}`}>
      {titulo && (
        <div className={`caja-titulo ${chico ? 'chico' : ''} ${extra ? 'fila entre' : ''}`}>
          <span>{titulo}</span>
          {extra}
        </div>
      )}
      {children}
    </section>
  )
}

export function Kpi({ etiqueta, valor, sub, tono = '' }: { etiqueta: string; valor: ReactNode; sub?: ReactNode; tono?: '' | 'rojo' | 'celeste' | 'gris' }) {
  return (
    <div className={`kpi ${tono}`}>
      <div className="etq">{etiqueta}</div>
      <div className="val">{valor}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  )
}

export type Tono = 'ok' | 'warn' | 'err' | 'info' | 'gris'
export const Badge = ({ tono, children }: { tono: Tono; children: ReactNode }) => <span className={`badge ${tono}`}>{children}</span>

export const CanalTag = ({ canal }: { canal: Canal }) => (
  <span className="canal"><Icon name={iconoCanal[canal]} size={15} />{CANALES[canal]}</span>
)

export function Aviso({ tono = 'info', titulo, children }: { tono?: 'info' | 'warn' | 'err' | 'ok'; titulo: ReactNode; children?: ReactNode }) {
  const ico: IconName = tono === 'ok' ? 'check' : tono === 'info' ? 'info' : 'alert'
  return (
    <div className={`aviso ${tono === 'info' ? '' : tono}`} role={tono === 'err' ? 'alert' : undefined}>
      <Icon name={ico} />
      <div><b>{titulo}</b>{children && <p>{children}</p>}</div>
    </div>
  )
}

export function Campo({ label, req, children, ayuda, className = '' }: { label: string; req?: boolean; children: ReactNode; ayuda?: ReactNode; className?: string }) {
  return (
    <label className={`campo ${className}`}>
      <span>{label}{req && <em> *</em>}</span>
      {children}
      {ayuda && <small>{ayuda}</small>}
    </label>
  )
}

export function Modal({ titulo, onClose, children, pie, ancho }: { titulo: string; onClose: () => void; children: ReactNode; pie?: ReactNode; ancho?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${ancho ? 'ancho' : ''}`} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="modal-cab">
          <h3>{titulo}</h3>
          <button className="btn-ico" onClick={onClose} aria-label="Cerrar"><Icon name="x" /></button>
        </div>
        <div className="modal-cuerpo">{children}</div>
        {pie && <div className="modal-pie">{pie}</div>}
      </div>
    </div>
  )
}

export function Vacio({ icono = 'box', texto, accion }: { icono?: IconName; texto: string; accion?: ReactNode }) {
  return (
    <div className="vacio">
      <Icon name={icono} size={42} stroke={1.5} />
      <p>{texto}</p>
      {accion}
    </div>
  )
}

export interface Columna<T> {
  titulo: string
  celda: (fila: T) => ReactNode
  clase?: string
}

/** Tabla con paginación al estilo "Pages: 1 2 3" de la tienda. */
export function Tabla<T>({ filas, columnas, clave, porPagina = 12, vacio = 'No hay registros para mostrar.', etiqueta = 'registros', pie }: {
  filas: T[]; columnas: Columna<T>[]; clave: (f: T) => string; porPagina?: number; vacio?: string; etiqueta?: string; pie?: ReactNode
}) {
  const [pagina, setPagina] = useState(1)
  const total = Math.max(1, Math.ceil(filas.length / porPagina))
  const actual = Math.min(pagina, total)
  const visibles = useMemo(() => filas.slice((actual - 1) * porPagina, actual * porPagina), [filas, actual, porPagina])
  return (
    <>
      <div className="tabla-meta">
        <span>{filas.length} {etiqueta}</span>
        {total > 1 && (
          <div className="paginas">
            <span>Páginas:</span>
            <button disabled={actual === 1} onClick={() => setPagina(actual - 1)} aria-label="Anterior"><Icon name="arrowLeft" size={14} /></button>
            {Array.from({ length: total }, (_, i) => i + 1)
              .filter((n) => n === 1 || n === total || Math.abs(n - actual) <= 1)
              .map((n, i, arr) => (
                <span key={n} className="fila" style={{ gap: 0 }}>
                  {i > 0 && n - arr[i - 1] > 1 && <span>…</span>}
                  <button className={n === actual ? 'activo' : ''} onClick={() => setPagina(n)}>{n}</button>
                </span>
              ))}
            <button disabled={actual === total} onClick={() => setPagina(actual + 1)} aria-label="Siguiente"><Icon name="arrowRight" size={14} /></button>
          </div>
        )}
      </div>
      <div className="tabla-wrap">
        <table className="tabla">
          <thead><tr>{columnas.map((c) => <th key={c.titulo} className={c.clase}>{c.titulo}</th>)}</tr></thead>
          <tbody>
            {visibles.length === 0 && <tr><td colSpan={columnas.length}><Vacio texto={vacio} /></td></tr>}
            {visibles.map((f) => <tr key={clave(f)}>{columnas.map((c) => <td key={c.titulo} className={c.clase}>{c.celda(f)}</td>)}</tr>)}
          </tbody>
          {pie}
        </table>
      </div>
    </>
  )
}

export function Segmentado<T extends string>({ opciones, valor, onChange }: { opciones: { id: T; etiqueta: string }[]; valor: T; onChange: (v: T) => void }) {
  return (
    <div className="segmentado" role="group">
      {opciones.map((o) => (
        <button key={o.id} type="button" className={o.id === valor ? 'activo' : ''} aria-pressed={o.id === valor} onClick={() => onChange(o.id)}>{o.etiqueta}</button>
      ))}
    </div>
  )
}
