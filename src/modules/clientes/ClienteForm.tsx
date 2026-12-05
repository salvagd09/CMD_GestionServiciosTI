import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Campo, Modal } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { normalizar } from '../../core/format'
import type { Cliente } from '../../core/types'
import { guardarCliente, type ClienteInput } from '../../services/clientes'

const vacio: ClienteInput = { tipoDoc: 'DNI', numDoc: '', nombre: '', telefono: '', email: '', direccion: '', distrito: '', notas: '' }

export function ClienteFormModal({ cliente, onClose, onSaved }: { cliente?: Cliente; onClose: () => void; onSaved?: (id: string) => void }) {
  const { run } = useApp()
  const [f, setF] = useState<ClienteInput>(cliente ? { ...cliente } : vacio)
  const set = <K extends keyof ClienteInput>(k: K, v: ClienteInput[K]) => setF((x) => ({ ...x, [k]: v }))
  const guardar = () => {
    const id = run((db, ctx) => guardarCliente(db, ctx, f), cliente ? 'Cliente actualizado.' : 'Cliente registrado.')
    if (typeof id === 'string') { onSaved?.(id); onClose() }
  }
  return (
    <Modal titulo={cliente ? 'Actualizar cliente' : 'Registrar cliente'} onClose={onClose}
      pie={<><button className="btn borde" onClick={onClose}>Cancelar</button><button className="btn" onClick={guardar}>Guardar</button></>}>
      <div className="form-grid">
        <Campo label="Tipo de documento" req>
          <select className="select" value={f.tipoDoc} onChange={(e) => set('tipoDoc', e.target.value as Cliente['tipoDoc'])}>
            <option value="DNI">DNI</option><option value="RUC">RUC</option><option value="CE">Carné de extranjería</option>
          </select>
        </Campo>
        <Campo label="N.° de documento" req>
          <input className="input" value={f.numDoc} onChange={(e) => set('numDoc', e.target.value)} inputMode="numeric" />
        </Campo>
        <Campo label={f.tipoDoc === 'RUC' ? 'Razón social' : 'Nombres y apellidos'} req className="full">
          <input className="input" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} />
        </Campo>
        <Campo label="Teléfono / WhatsApp" req><input className="input" value={f.telefono} onChange={(e) => set('telefono', e.target.value)} /></Campo>
        <Campo label="Correo electrónico"><input className="input" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Campo>
        <Campo label="Dirección"><input className="input" value={f.direccion} onChange={(e) => set('direccion', e.target.value)} /></Campo>
        <Campo label="Distrito / Ciudad"><input className="input" value={f.distrito} onChange={(e) => set('distrito', e.target.value)} /></Campo>
        <Campo label="Notas" className="full"><textarea className="textarea" value={f.notas} onChange={(e) => set('notas', e.target.value)} placeholder="Preferencias, medidas del ambiente, referencias…" /></Campo>
      </div>
    </Modal>
  )
}

/** Buscador de cliente con opción de registrar uno nuevo sin salir del formulario. */
export function SelectorCliente({ valor, onChange }: { valor: string; onChange: (id: string) => void }) {
  const { db, puede } = useApp()
  const [q, setQ] = useState('')
  const [nuevo, setNuevo] = useState(false)
  const sel = db.clientes.find((c) => c.id === valor)
  const lista = useMemo(() => {
    const t = normalizar(q.trim())
    if (!t) return []
    return db.clientes.filter((c) => normalizar(`${c.nombre} ${c.numDoc} ${c.telefono}`).includes(t)).slice(0, 6)
  }, [q, db.clientes])

  if (sel) {
    return (
      <div className="aviso ok" style={{ marginBottom: 0 }}>
        <Icon name="user" />
        <div style={{ flex: 1 }}>
          <b>{sel.nombre}</b>
          <p>{sel.tipoDoc} {sel.numDoc} · {sel.telefono}{sel.distrito ? ` · ${sel.distrito}` : ''}</p>
        </div>
        <button type="button" className="btn texto" onClick={() => onChange('')}>Cambiar</button>
      </div>
    )
  }
  return (
    <div style={{ position: 'relative' }}>
      <div className="fila">
        <div className="input-busqueda" style={{ flex: 1 }}>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, DNI/RUC o teléfono…" />
          <Icon name="search" size={16} />
        </div>
        {puede('clientes.editar') && <button type="button" className="btn borde" onClick={() => setNuevo(true)}><Icon name="plus" size={14} /> Nuevo cliente</button>}
      </div>
      {lista.length > 0 && (
        <div className="resultados-busqueda" style={{ left: 0, right: 'auto', width: '100%' }}>
          {lista.map((c) => (
            <a key={c.id} href="#" onClick={(e) => { e.preventDefault(); onChange(c.id); setQ('') }}>{c.nombre}<small>{c.tipoDoc} {c.numDoc} · {c.telefono}</small></a>
          ))}
        </div>
      )}
      {q.trim().length > 1 && lista.length === 0 && <small className="texto-sec">No se encontró el cliente. Puedes registrarlo como nuevo.</small>}
      {nuevo && <ClienteFormModal onClose={() => setNuevo(false)} onSaved={onChange} />}
    </div>
  )
}
