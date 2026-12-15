import { useState, type InputHTMLAttributes } from 'react'
import { Icon } from './Icon'

/** Campo de contraseña con botón de ojo para mostrarla u ocultarla (siempre empieza oculta). */
export function InputContrasena(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>) {
  const [visible, setVisible] = useState(false)
  const accion = visible ? 'Ocultar contraseña' : 'Mostrar contraseña'
  return (
    <div className="input-contrasena">
      <input {...props} className="input" type={visible ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={accion} title={accion}>
        <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
      </button>
    </div>
  )
}
