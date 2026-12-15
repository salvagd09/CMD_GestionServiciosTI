import { useState, type FormEvent } from 'react'
import { InputContrasena } from '../../components/CampoContrasena'
import { Icon } from '../../components/Icon'
import { Logo } from '../../components/Layout'
import { Aviso, Campo } from '../../components/ui'
import { useApp } from '../../core/AppContext'
import type { Rol } from '../../core/types'
import { cambiarContrasena, crearCuentaInvitada, enviarRecuperacion } from '../../data/remoto'

type Vista = 'ingresar' | 'crear' | 'recuperar' | 'nueva'

const TITULOS: Record<Vista, [string, string]> = {
  ingresar: ['Iniciar sesión', 'Ingresa con tu usuario asignado por el administrador.'],
  crear: ['Crear mi cuenta', 'Solo para correos invitados por el administrador de tu empresa.'],
  recuperar: ['Recuperar contraseña', 'Te enviaremos un enlace para crear una nueva contraseña.'],
  nueva: ['Nueva contraseña', 'Escribe la contraseña que usarás para ingresar.'],
}

export default function Login() {
  const { db, login, modo, recuperacion, terminarRecuperacion, notify } = useApp()
  const enLinea = modo === 'supabase'
  const [vista, setVista] = useState<Vista>(recuperacion ? 'nueva' : 'ingresar')
  const [empresa, setEmpresa] = useState(() => (enLinea ? localStorage.getItem('gestor-ventas.codigo') ?? '' : db.empresa.codigo))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  // En la demo se entra con un clic; el formulario queda como opción secundaria
  const [conFormulario, setConFormulario] = useState(enLinea)

  const cambiarVista = (v: Vista) => { setVista(v); setError(null); setMensaje(null); setPassword(''); setPassword2('') }

  /** Solo modo demostración: entra con la primera cuenta activa de ese rol. */
  const entrarDemo = async (rol: Rol) => {
    const u = db.usuarios.find((x) => x.rol === rol && x.activo)
    setError(u ? await login(db.empresa.codigo, u.email, u.password) : 'No hay una cuenta activa con ese rol en la demo.')
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null); setMensaje(null)
    if ((vista === 'crear' || vista === 'nueva') && password !== password2) { setError('Las contraseñas no coinciden.'); return }
    setEnviando(true)
    try {
      if (vista === 'ingresar') {
        setError(await login(empresa, email, password))
      } else if (vista === 'crear') {
        const r = await crearCuentaInvitada(email, password)
        if (r.error) setError(r.error)
        else if (r.confirmar) { cambiarVista('ingresar'); setMensaje('Cuenta creada. Revisa tu correo y confirma tu dirección para poder ingresar.') }
        else { cambiarVista('ingresar'); setMensaje('Cuenta creada. Ya puedes iniciar sesión.') }
      } else if (vista === 'recuperar') {
        const err = await enviarRecuperacion(email)
        if (err) setError(err)
        else setMensaje('Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.')
      } else {
        const err = await cambiarContrasena(password)
        if (err) setError(err)
        else { terminarRecuperacion(); notify('Contraseña actualizada.') }
      }
    } catch (err) {
      console.error(err)
      setError('No se pudo conectar con el servidor. Revisa tu conexión a internet.')
    } finally {
      setEnviando(false)
    }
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
              <h2>{enLinea ? TITULOS[vista][0] : 'Prueba la demo'}</h2>
              <p className="texto-sec" style={{ margin: '6px 0 0' }}>{enLinea ? TITULOS[vista][1] : 'Elige un perfil para entrar. No necesitas registrarte y todos los datos son ficticios.'}</p>
            </div>
            {error && <Aviso tono="err" titulo={error} />}
            {mensaje && <Aviso tono="ok" titulo={mensaje} />}
            {!enLinea && (
              <div className="demo-entrar">
                <button type="button" className="btn" onClick={() => entrarDemo('ADMIN')}><Icon name="lock" size={16} /> Entrar como administrador</button>
                <small className="texto-sec">Reportes, inventario, productos, usuarios y supervisión de ventas.</small>
                <button type="button" className="btn azul" onClick={() => entrarDemo('VENDEDOR')}><Icon name="user" size={16} /> Entrar como vendedor</button>
                <small className="texto-sec">Ventas, pagos, clientes, proformas y cotizaciones a medida.</small>
              </div>
            )}
            {conFormulario && <>
            {vista === 'ingresar' && (
              <Campo label="Código de empresa" req ayuda="Identifica a tu empresa dentro de la plataforma.">
                <input className="input" value={empresa} onChange={(e) => setEmpresa(e.target.value)} autoComplete="organization" required />
              </Campo>
            )}
            {vista !== 'nueva' && (
              <Campo label="Correo electrónico" req>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
              </Campo>
            )}
            {vista !== 'recuperar' && (
              <Campo label={vista === 'ingresar' ? 'Contraseña' : 'Contraseña nueva'} req ayuda={vista === 'ingresar' ? undefined : 'Mínimo 6 caracteres.'}>
                <InputContrasena key={vista} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={vista === 'ingresar' ? 'current-password' : 'new-password'} required minLength={vista === 'ingresar' ? undefined : 6} />
              </Campo>
            )}
            {(vista === 'crear' || vista === 'nueva') && (
              <Campo label="Repite la contraseña" req>
                <InputContrasena key={vista} value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" required />
              </Campo>
            )}
            <button className="btn" type="submit" disabled={enviando}>
              {enviando ? 'Procesando…' : vista === 'ingresar' ? 'Ingresar' : vista === 'crear' ? 'Crear cuenta' : vista === 'recuperar' ? 'Enviar enlace' : 'Guardar contraseña'}
              {!enviando && <Icon name="arrowRight" size={16} />}
            </button>
            </>}
            {enLinea && vista !== 'nueva' && (
              <div className="login-enlaces">
                {vista === 'ingresar'
                  ? <><button type="button" onClick={() => cambiarVista('crear')}>Me invitaron: crear mi cuenta</button><button type="button" onClick={() => cambiarVista('recuperar')}>¿Olvidaste tu contraseña?</button></>
                  : <button type="button" onClick={() => cambiarVista('ingresar')}>← Volver a iniciar sesión</button>}
              </div>
            )}
            {!enLinea && (
              <div className="login-enlaces">
                <button type="button" onClick={() => { setConFormulario(!conFormulario); setError(null) }}>{conFormulario ? 'Ocultar el formulario' : 'Ingresar con correo y contraseña'}</button>
              </div>
            )}
            <span className={`modo-conexion ${enLinea ? 'en-linea' : ''}`}>{enLinea ? 'Conectado al servidor (Supabase)' : 'Modo demostración: datos guardados solo en este navegador'}</span>
          </form>
        </section>
      </div>
      <footer className="pie"><div className="contenedor"><span>Consorcio Metálicos Díaz · Cliente piloto</span><span>Datos personales tratados conforme a la Ley N.° 29733</span></div></footer>
    </div>
  )
}
