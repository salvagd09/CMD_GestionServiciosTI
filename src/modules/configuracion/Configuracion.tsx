import { useRef } from 'react'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Aviso, Badge, Caja, TituloPagina } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { PLANES, soles } from '../../core/format'
import { PLANES_DETALLE } from '../../core/permissions'
import type { Database, PlanId } from '../../core/types'
import { usuariosActivos } from '../../services/usuarios'

export default function Configuracion() {
  const { db, modo, ejecutar, restaurarDemo, importar, notify } = useApp()
  const enLinea = modo === 'supabase'
  const archivo = useRef<HTMLInputElement>(null)
  const planes = Object.keys(PLANES_DETALLE) as PlanId[]
  const si = (b: boolean) => (b ? <Icon name="check" size={16} /> : <span className="texto-sec">—</span>)

  const descargar = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }))
    a.download = `respaldo_${db.empresa.codigo}_${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    notify('Respaldo descargado.')
  }
  const restaurar = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as Database
      if (!d.empresa || !Array.isArray(d.ventas) || !Array.isArray(d.usuarios)) throw new Error()
      if (confirm('Se reemplazarán todos los datos actuales por los del respaldo. ¿Continuar?')) importar(d)
    } catch {
      notify('El archivo no es un respaldo válido.', 'error')
    }
  }

  return (
    <>
      <Migas items={[{ etiqueta: 'Empresa y suscripción' }]} />
      <TituloPagina titulo="Empresa y suscripción" sub="Contexto de la empresa dentro de la plataforma SaaS y límites del plan contratado." />
      <div className="con-lateral">
        <aside>
          <Caja titulo="Empresa" chico>
            <dl className="dl" style={{ gridTemplateColumns: '1fr' }}>
              <dt>Razón social</dt><dd>{db.empresa.razonSocial}</dd>
              <dt>RUC</dt><dd>{db.empresa.ruc}</dd>
              <dt>Código de empresa</dt><dd><code>{db.empresa.codigo}</code></dd>
              <dt>Dirección</dt><dd>{db.empresa.direccion}</dd>
              <dt>Plan actual</dt><dd><Badge tono="info">{PLANES[db.empresa.plan]}</Badge></dd>
              <dt>Usuarios activos</dt><dd>{usuariosActivos(db)} de {PLANES_DETALLE[db.empresa.plan].usuarios}</dd>
            </dl>
          </Caja>
          <Caja titulo="Copias de seguridad" chico>
            <p className="texto-sec" style={{ marginTop: 0 }}>
              {enLinea
                ? 'Los datos están en la base PostgreSQL de Supabase. Descarga periódicamente una copia de los datos de tu empresa; el proveedor gestiona además los respaldos completos de la base.'
                : 'En producción el proveedor realiza respaldos automáticos. Aquí puedes descargar una copia manual.'}
            </p>
            <div className="grid" style={{ gap: 10 }}>
              <button className="btn azul" onClick={descargar}><Icon name="download" size={15} /> Descargar respaldo</button>
              {!enLinea && <>
                <button className="btn borde" onClick={() => archivo.current?.click()}><Icon name="upload" size={15} /> Restaurar respaldo</button>
                <button className="btn texto" onClick={() => confirm('¿Restaurar los datos de demostración? Se perderán los cambios realizados.') && restaurarDemo()}><Icon name="refresh" size={15} /> Restaurar datos demo</button>
                <input ref={archivo} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) restaurar(f); e.target.value = '' }} />
              </>}
            </div>
          </Caja>
        </aside>

        <div>
          {enLinea
            ? <Aviso titulo="Suscripción">El cambio de plan se aplica de inmediato a los límites de usuarios y reportes, y queda registrado en la auditoría.</Aviso>
            : <Aviso titulo="Demostración">El cambio de plan se simula aquí para mostrar cómo varían los límites de usuarios y los reportes habilitados.</Aviso>}
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr><th>Característica</th>{planes.map((p) => <th key={p} className="num" style={{ textAlign: 'center' }}>{PLANES[p]}{p === db.empresa.plan && <><br /><Badge tono="ok">Actual</Badge></>}</th>)}</tr>
              </thead>
              <tbody>
                {([
                  ['Usuarios', (p: PlanId) => PLANES_DETALLE[p].usuarios],
                  ['Establecimientos', (p: PlanId) => (PLANES_DETALLE[p].establecimientos > 1 ? `Hasta ${PLANES_DETALLE[p].establecimientos}` : 1)],
                  ['Ventas, clientes e inventario', () => si(true)],
                  ['Proformas y cotizaciones personalizadas', () => si(true)],
                  ['Registro del canal de venta', () => si(true)],
                  ['Reportes por vendedor y canal', (p: PlanId) => si(PLANES_DETALLE[p].reportesVendedorCanal)],
                  ['Inventario y reportes por sede', (p: PlanId) => si(PLANES_DETALLE[p].reportesPorSede)],
                  ['Soporte prioritario', (p: PlanId) => si(PLANES_DETALLE[p].soportePrioritario)],
                  ['Mensualidad', (p: PlanId) => <b>{soles(PLANES_DETALLE[p].mensualidad)}</b>],
                  ['Implementación (pago único)', (p: PlanId) => soles(PLANES_DETALLE[p].implementacion)],
                ] as const).map(([t, f]) => (
                  <tr key={t}><td>{t}</td>{planes.map((p) => <td key={p} style={{ textAlign: 'center' }}>{f(p)}</td>)}</tr>
                ))}
                <tr>
                  <td />
                  {planes.map((p) => (
                    <td key={p} style={{ textAlign: 'center' }}>
                      {p === db.empresa.plan ? <span className="texto-sec">Plan vigente</span>
                        : PLANES_DETALLE[p].disponible ? <button className="btn chico azul" onClick={() => ejecutar((a) => a.cambiarPlan(p), `Plan cambiado a ${PLANES[p]}.`)}>Cambiar</button>
                        : <Badge tono="gris">Próximamente</Badge>}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="texto-sec">Tarifas con IGV. Multisede es una ampliación futura condicionada a su desarrollo. La implementación incluye configuración inicial, migración desde Excel, creación de usuarios y capacitación.</p>
        </div>
      </div>
    </>
  )
}
