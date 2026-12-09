import { useEffect, useRef, useState, type ReactNode } from 'react'
import { nombreDe, useApp } from '../core/AppContext'
import { soles } from '../core/format'
import type { Permiso } from '../core/permissions'
import { Link, useRoute } from '../core/router'
import type { Database, Proforma, Usuario } from '../core/types'
import { estadoProforma, totalProforma } from '../services/documentos'
import { stockBajo } from '../services/productos'
import { Icon, type IconName } from './Icon'

const MAXIMO_POR_SECCION = 4
/** Se avisa de las proformas vigentes que vencen dentro de estos días (hoy incluido). */
const DIAS_AVISO_PROFORMA = 3

/**
 * La clave identifica el aviso *en su estado actual*: si cambia (el stock baja más, la proforma está
 * un día más cerca de vencer, el backend crea un recordatorio nuevo), el aviso vuelve a aparecer.
 */
interface Aviso { clave: string; to: string; titulo: string; detalle: ReactNode }

/** Avisos que el usuario ya abrió: se guardan en este navegador, por usuario. */
const claveVistos = (userId: string) => `gestor-ventas.notificaciones-vistas.${userId}`
function leerVistos(userId: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(claveVistos(userId)) ?? '[]') as string[]) } catch { return new Set() }
}
interface Seccion { id: string; titulo: string; icono: IconName; tono: 'rojo' | 'ambar' | 'azul'; avisos: Aviso[]; verTodo: { to: string; texto: string } }

/** Días de calendario que faltan para que venza la proforma (0 = vence hoy). */
function diasParaVencer(p: Proforma): number {
  const vence = new Date(p.fecha)
  vence.setDate(vence.getDate() + p.validezDias)
  const hoy = new Date()
  const soloFecha = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((soloFecha(vence) - soloFecha(hoy)) / 86_400_000)
}

const textoVence = (dias: number) => (dias <= 0 ? 'vence hoy' : dias === 1 ? 'vence mañana' : `vence en ${dias} días`)

function armarSecciones(db: Database, user: Usuario, puede: (p: Permiso) => boolean, conCobros: boolean): Seccion[] {
  const n = nombreDe(db)
  const secciones: Seccion[] = []

  // 1. Recordatorios de cobro (los genera el backend cada mañana; RLS ya filtra por vendedor)
  if (conCobros) {
    const recs = [...(db.recordatorios ?? [])].sort((a, b) => b.diasPendiente - a.diasPendiente)
    secciones.push({
      id: 'cobros', titulo: 'Saldos por cobrar', icono: 'wallet', tono: 'rojo',
      avisos: recs.map((r) => {
        const v = db.ventas.find((x) => x.id === r.ventaId)
        return {
          clave: `cobro:${r.id}`, to: `/ventas/${r.ventaId}`, titulo: `${v?.numero ?? 'Venta'} · ${v ? n.cliente(v.clienteId) : '—'}`,
          detalle: <>Saldo <strong>{soles(r.saldo)}</strong> · {r.diasPendiente} {r.diasPendiente === 1 ? 'día' : 'días'} pendiente</>,
        }
      }),
      verTodo: { to: '/pagos?vista=recordatorios', texto: 'Ver recordatorios' },
    })
  }

  // 2. Productos activos con stock bajo o agotado (primero los agotados)
  const bajos = stockBajo(db).sort((a, b) => (a.stock === 0 ? -1 : 0) - (b.stock === 0 ? -1 : 0) || a.stock - a.stockMinimo - (b.stock - b.stockMinimo))
  secciones.push({
    id: 'stock', titulo: 'Stock bajo o agotado', icono: 'box', tono: 'ambar',
    avisos: bajos.map((p) => ({
      clave: `stock:${p.id}:${p.stock}`, to: `/catalogo?ver=${p.id}`, titulo: `${p.codigo} · ${p.nombre}`,
      detalle: p.stock === 0 ? <strong>Agotado</strong> : <>Quedan <strong>{p.stock}</strong> · mínimo {p.stockMinimo}</>,
    })),
    verTodo: puede('inventario.gestionar') ? { to: '/inventario', texto: 'Ver inventario' } : { to: '/catalogo', texto: 'Ver catálogo' },
  })

  // 3. Proformas vigentes que vencen pronto (el vendedor ve las suyas; el administrador, todas)
  const porVencer = db.proformas
    .filter((p) => estadoProforma(p) === 'VIGENTE' && (puede('ventas.supervisar') || p.vendedorId === user.id))
    .map((p) => ({ p, dias: diasParaVencer(p) }))
    .filter((x) => x.dias < DIAS_AVISO_PROFORMA)
    .sort((a, b) => a.dias - b.dias)
  secciones.push({
    id: 'proformas', titulo: 'Proformas por vencer', icono: 'file', tono: 'azul',
    avisos: porVencer.map(({ p, dias }) => ({
      clave: `proforma:${p.id}:${dias}`, to: `/proformas/${p.id}`, titulo: `${p.numero} · ${n.cliente(p.clienteId)}`,
      detalle: <>{soles(totalProforma(p))} · <strong>{textoVence(dias)}</strong></>,
    })),
    verTodo: { to: '/proformas', texto: 'Ver proformas' },
  })

  return secciones.filter((s) => s.avisos.length > 0)
}

/**
 * Campana de notificaciones: saldos por cobrar (recordatorios del backend), productos con stock
 * bajo o agotado y proformas por vencer. El contador suma todos los avisos.
 */
export function Notificaciones() {
  const { db, user, modo, puede } = useApp()
  const { path } = useRoute()
  const [abierto, setAbierto] = useState(false)
  // Layout monta este componente con key={user.id}: al cambiar de usuario se vuelven a leer sus vistos
  const [vistos, setVistos] = useState(() => (user ? leerVistos(user.id) : new Set<string>()))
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

  if (!user) return null
  // Los recordatorios de cobro solo existen con Supabase (los crea el backend)
  const todas = armarSecciones(db, user, puede, modo === 'supabase' || !!db.recordatorios)
  const secciones = todas
    .map((s) => ({ ...s, avisos: s.avisos.filter((a) => !vistos.has(a.clave)) }))
    .filter((s) => s.avisos.length > 0)
  const total = secciones.reduce((s, x) => s + x.avisos.length, 0)

  // Guarda como vistos los avisos indicados; descarta los que ya no existen para no acumular basura
  const marcarVistos = (claves: string[]) => {
    const vigentes = new Set(todas.flatMap((s) => s.avisos.map((a) => a.clave)))
    const nuevos = new Set([...vistos, ...claves].filter((c) => vigentes.has(c)))
    setVistos(nuevos)
    try { localStorage.setItem(claveVistos(user.id), JSON.stringify([...nuevos])) } catch { /* sin espacio: solo dura esta sesión */ }
  }
  const etiqueta = total === 0 ? 'Notificaciones: todo al día' : `Notificaciones: ${total} ${total === 1 ? 'aviso' : 'avisos'}`

  return (
    <div className="notificaciones" ref={ref}>
      <button className="campana" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} aria-label={etiqueta} title={etiqueta}>
        <Icon name="bell" size={20} />
        {total > 0 && <span className="campana-contador" aria-hidden="true">{total > 99 ? '99+' : total}</span>}
      </button>
      {abierto && (
        <div className="menu-notificaciones" role="dialog" aria-label="Notificaciones">
          <div className="cab">
            <b>Notificaciones</b>
            <small>{total === 0 ? 'Todo al día' : `${total} ${total === 1 ? 'aviso pendiente' : 'avisos pendientes'}`}</small>
            {total > 0 && (
              <button type="button" className="marcar-todo" onClick={() => marcarVistos(secciones.flatMap((s) => s.avisos.map((a) => a.clave)))}>
                <Icon name="check" size={13} /> Marcar todo como visto
              </button>
            )}
          </div>
          {total === 0 ? (
            <p className="vacio"><Icon name="check" size={16} /> No tienes avisos nuevos.</p>
          ) : (
            <div className="secciones">
              {secciones.map((s) => (
                <section key={s.id} className={`seccion-notif ${s.tono}`}>
                  <div className="titulo-seccion">
                    <span>{s.titulo} <em>{s.avisos.length}</em></span>
                    <Link to={s.verTodo.to}>{s.avisos.length > MAXIMO_POR_SECCION ? `Ver los ${s.avisos.length}` : s.verTodo.texto}</Link>
                  </div>
                  <ul>
                    {s.avisos.slice(0, MAXIMO_POR_SECCION).map((a) => (
                      <li key={a.clave}>
                        <Link to={a.to} onClick={() => marcarVistos([a.clave])}>
                          <span className="icono"><Icon name={s.icono} size={16} /></span>
                          <span className="texto"><b>{a.titulo}</b><small>{a.detalle}</small></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
