/* eslint-disable react-refresh/only-export-components -- utilidades junto a componentes; solo afecta al HMR */
// Enrutador mínimo basado en hash (#/ruta?param=valor), sin dependencias externas.
import { useEffect, useState, type AnchorHTMLAttributes } from 'react'

function leer() {
  const h = location.hash.replace(/^#/, '') || '/'
  const [path, qs = ''] = h.split('?')
  return { path: path.replace(/\/+$/, '') || '/', query: new URLSearchParams(qs) }
}

export function useRoute() {
  const [r, setR] = useState(leer)
  useEffect(() => {
    const on = () => { setR(leer()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return r
}

export const navigate = (to: string) => { location.hash = to.startsWith('#') ? to : `#${to}` }

/** Compara un patrón como "/ventas/:id" y devuelve sus parámetros. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean)
  const b = path.split('/').filter(Boolean)
  if (a.length !== b.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i])
    else if (a[i] !== b[i]) return null
  }
  return params
}

export function Link({ to, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={`#${to}`} {...rest} />
}
