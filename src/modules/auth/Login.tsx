import { useState, type FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import { Logo } from '../../components/Layout'
import { Aviso, Campo } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import { ROLES } from '../../core/format'

export default function Login() {
  const { db, login } = useApp()
  const [empresa, setEmpresa] = useState(db.empresa.codigo)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    setError(login(empresa, email, password))
  }

  return (
    <div className="login">
      <div className="topbar"><div className="contenedor"><span className="empresa-tag"><Icon name="lock" size={14} /> Acceso seguro · identificación de empresa · permisos por rol</span></div></div>
      <div className="login-cuerpo">
        <section className="login-lado">
          <span style={{ background: '#fff', padding: 10, alignSelf: 'flex-start' }}><Logo alto={52} /></span>
          <h1>Sistema gestor<br />de ventas</h1>
          <p>Centraliza en una sola plataforma las ventas de la tienda física, WhatsApp, llamadas y la página web: clientes, stock, proformas y cotizaciones de muebles a medida.</p>
          <ul>
            <li><Icon name="check" /> Ventas con canal de origen y vendedor responsable</li>
            <li><Icon name="check" /> Historial unificado de clientes</li>
            <li><Icon name="check" /> Stock en tiempo real y proformas de catálogo</li>
            <li><Icon name="check" /> Cotizaciones con medidas, especificaciones y precio acordado</li>
            <li><Icon name="check" /> Reportes por periodo, vendedor y canal</li>
          </ul>
        </section>
        <section className="login-form">
          <form onSubmit={enviar}>
            <div>
              <h2>Iniciar sesión</h2>
              <p className="texto-sec" style={{ margin: '6px 0 0' }}>Ingresa con tu usuario asignado por el administrador.</p>
            </div>
            {error && <Aviso tono="err" titulo={error} />}
            <Campo label="Código de empresa" req ayuda="Identifica a tu empresa dentro de la plataforma.">
              <input className="input" value={empresa} onChange={(e) => setEmpresa(e.target.value)} autoComplete="organization" required />
            </Campo>
            <Campo label="Correo electrónico" req>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
            </Campo>
            <Campo label="Contraseña" req>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </Campo>
            <button className="btn" type="submit">Ingresar <Icon name="arrowRight" size={16} /></button>
            <div className="demo-cuentas">
              <small className="texto-sec">Cuentas de demostración (clic para completar):</small>
              {db.usuarios.filter((u) => u.activo).slice(0, 3).map((u) => (
                <button type="button" key={u.id} onClick={() => { setEmail(u.email); setPassword(u.password); setError(null) }}>
                  <span><b>{u.nombre}</b><br /><small className="texto-sec">{u.email}</small></span>
                  <span className={`badge ${u.rol === 'ADMIN' ? 'err' : 'info'}`}>{ROLES[u.rol]}</span>
                </button>
              ))}
            </div>
          </form>
        </section>
      </div>
      <footer className="pie"><div className="contenedor"><span>Consorcio Metálicos Díaz · Cliente piloto</span><span>Datos personales tratados conforme a la Ley N.° 29733</span></div></footer>
    </div>
  )
}
