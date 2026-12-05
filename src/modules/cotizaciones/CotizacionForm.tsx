import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Migas } from '../../components/Layout'
import { Caja, Campo, TituloPagina, Vacio } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { CANALES, CANALES_DIRECTOS } from '../../core/format'
import { navigate, useRoute } from '../../core/router'
import type { CanalDirecto } from '../../core/types'
import { guardarCotizacion, type CotizacionInput } from '../../services/documentos'
import { SelectorCliente } from '../clientes/ClienteForm'

const TIPOS = ['Closet empotrado', 'Mueble de cocina', 'Centro de entretenimiento', 'Escritorio a medida', 'Biblioteca', 'Módulo de recepción', 'Ropero', 'Mueble de baño', 'Otro']
const MATERIALES = ['Melamina 18 mm', 'Melamina 18 mm hidrófuga', 'Melamina 25 mm', 'Melamina + vidrio templado', 'MDF laqueado']

export default function CotizacionForm({ id }: { id?: string }) {
  const { db, run } = useApp()
  const { query } = useRoute()
  const ex = id ? db.cotizaciones.find((c) => c.id === id) : undefined
  const [f, setF] = useState<CotizacionInput>(ex ? { ...ex } : {
    clienteId: query.get('cliente') ?? '', canal: 'TIENDA', tipoMueble: '', descripcion: '', ancho: 0, alto: 0, profundidad: 0,
    material: 'Melamina 18 mm', color: '', especificaciones: '', precioAcordado: 0, plazoEntregaDias: 15,
  })
  if (id && !ex) return <Vacio texto="La cotización no existe." />
  const set = <K extends keyof CotizacionInput>(k: K, v: CotizacionInput[K]) => setF((x) => ({ ...x, [k]: v }))
  const num = (k: 'ancho' | 'alto' | 'profundidad' | 'precioAcordado' | 'plazoEntregaDias') => (
    <input className="input" type="number" min={0} step={k === 'precioAcordado' ? '0.01' : '1'} value={f[k] || ''} onChange={(e) => set(k, +e.target.value)} />
  )
  const guardar = () => {
    const r = run((d, c) => guardarCotizacion(d, c, f), ex ? 'Cotización actualizada.' : 'Cotización registrada.')
    if (typeof r === 'string') navigate(`/cotizaciones/${r}`)
  }

  return (
    <>
      <Migas items={[{ etiqueta: 'Cotizaciones a medida', to: '/cotizaciones' }, { etiqueta: ex ? `Editar ${ex.numero}` : 'Nueva cotización' }]} />
      <TituloPagina titulo={ex ? `Editar cotización ${ex.numero}` : 'Nueva cotización a medida'} sub="Registra todo lo acordado con el cliente para no perder medidas, especificaciones ni precio entre chats y archivos."
        acciones={<><button className="btn borde" onClick={() => history.back()}>Cancelar</button><button className="btn" onClick={guardar}><Icon name="check" size={15} /> Guardar</button></>} />
      <div className="grid">
        <Caja titulo="Cliente y canal" chico>
          <div className="form-grid">
            <div className="full"><SelectorCliente valor={f.clienteId} onChange={(v) => set('clienteId', v)} /></div>
            <Campo label="Canal de atención" req>
              <select className="select" value={f.canal} onChange={(e) => set('canal', e.target.value as CanalDirecto)}>
                {CANALES_DIRECTOS.map((c) => <option key={c} value={c}>{CANALES[c]}</option>)}
              </select>
            </Campo>
          </div>
        </Caja>
        <Caja titulo="Requerimiento del mueble" chico>
          <div className="form-grid">
            <Campo label="Tipo de mueble" req>
              <input className="input" list="tipos" value={f.tipoMueble} onChange={(e) => set('tipoMueble', e.target.value)} />
              <datalist id="tipos">{TIPOS.map((t) => <option key={t} value={t} />)}</datalist>
            </Campo>
            <Campo label="Descripción breve"><input className="input" value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} placeholder="Ej.: Closet de 4 puertas corredizas" /></Campo>
          </div>
          <div className="form-grid tres mt">
            <Campo label="Ancho (cm)" req>{num('ancho')}</Campo>
            <Campo label="Alto (cm)" req>{num('alto')}</Campo>
            <Campo label="Profundidad (cm)" req>{num('profundidad')}</Campo>
          </div>
          <div className="form-grid mt">
            <Campo label="Material" req>
              <input className="input" list="materiales" value={f.material} onChange={(e) => set('material', e.target.value)} />
              <datalist id="materiales">{MATERIALES.map((t) => <option key={t} value={t} />)}</datalist>
            </Campo>
            <Campo label="Color / acabado"><input className="input" value={f.color} onChange={(e) => set('color', e.target.value)} /></Campo>
            <Campo label="Especificaciones" className="full" ayuda="Herrajes, distribución interna, cajones, accesorios, instalación, etc.">
              <textarea className="textarea" value={f.especificaciones} onChange={(e) => set('especificaciones', e.target.value)} />
            </Campo>
          </div>
        </Caja>
        <Caja titulo="Acuerdo comercial" chico>
          <div className="form-grid">
            <Campo label="Precio acordado (S/)" req ayuda="Precio final con IGV acordado con el cliente.">{num('precioAcordado')}</Campo>
            <Campo label="Plazo de entrega (días)" req>{num('plazoEntregaDias')}</Campo>
          </div>
        </Caja>
      </div>
    </>
  )
}
