// Gráficos de una sola serie (un solo tono de marca, sin leyenda; el título nombra la serie).
import { useEffect, useRef, useState } from 'react'

interface Dato {
  id: string
  etiqueta: string
  valor: number
  detalle?: string
}

/** Barras horizontales: comparación de magnitudes entre categorías. */
export function BarrasH({ datos, formato }: { datos: Dato[]; formato: (n: number) => string }) {
  const max = Math.max(1, ...datos.map((d) => d.valor))
  return (
    <div className="barras-h">
      {datos.map((d) => (
        <div className="barra-h" key={d.id} title={`${d.etiqueta}: ${formato(d.valor)}${d.detalle ? ` · ${d.detalle}` : ''}`}>
          <span className="etq">{d.etiqueta}</span>
          <div className="pista"><div className="relleno" style={{ width: `${(d.valor / max) * 100}%` }} /></div>
          <span className="valor">{formato(d.valor)}</span>
        </div>
      ))}
    </div>
  )
}

const niceMax = (v: number) => {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  const paso = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => n <= x) ?? 10
  return paso * p
}

/** Columnas verticales para series temporales, con tooltip al pasar el cursor. */
export function Columnas({ datos, formato, alto = 240 }: { datos: Dato[]; formato: (n: number) => string; alto?: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(800)
  // El ancho del SVG sigue al contenedor para que los textos mantengan su tamaño real
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, Math.round(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  const H = alto
  const m = { t: 10, r: 8, b: 26, l: 64 }
  const iw = W - m.l - m.r
  const ih = H - m.t - m.b
  const max = niceMax(Math.max(...datos.map((d) => d.valor), 0))
  const paso = iw / Math.max(1, datos.length)
  const bw = Math.max(2, Math.min(42, paso - 2))
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max)
  const cadaEtq = Math.ceil(datos.length / 12)
  const corto = (n: number) => (n >= 1000 ? `S/ ${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : `S/ ${n}`)
  const h = hover !== null ? datos[hover] : null

  return (
    <div className="grafico-v" ref={ref} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label="Gráfico de columnas">
        {ticks.map((t) => (
          <g key={t}>
            <line className={t === 0 ? 'base' : 'grilla'} x1={m.l} x2={W - m.r} y1={m.t + ih - (t / max) * ih} y2={m.t + ih - (t / max) * ih} />
            <text className="eje" x={m.l - 8} y={m.t + ih - (t / max) * ih + 4} textAnchor="end">{corto(t)}</text>
          </g>
        ))}
        {datos.map((d, i) => {
          const bh = (d.valor / max) * ih
          const x = m.l + i * paso + (paso - bw) / 2
          const y = m.t + ih - bh
          const r = Math.min(4, bw / 2, bh)
          return (
            <g key={d.id} onMouseEnter={() => setHover(i)}>
              <rect x={m.l + i * paso} y={m.t} width={paso} height={ih} fill="transparent" />
              {bh > 0 && (
                <path
                  className={`barra ${hover === i ? 'hover' : ''}`}
                  d={`M${x},${y + bh} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${y + bh} Z`}
                  fill={hover === i ? 'var(--azul-link)' : 'var(--azul)'}
                />
              )}
              {i % cadaEtq === 0 && <text className="eje" x={m.l + i * paso + paso / 2} y={H - 8} textAnchor="middle">{d.etiqueta}</text>}
            </g>
          )
        })}
      </svg>
      {h && hover !== null && (
        <div className="tooltip" style={{ left: `${((m.l + hover * paso + paso / 2) / W) * 100}%`, top: `${((m.t + ih - (h.valor / max) * ih) / H) * 100}%` }}>
          <b>{h.etiqueta}</b>
          {formato(h.valor)}{h.detalle && <span className="texto-sec"> · {h.detalle}</span>}
        </div>
      )}
    </div>
  )
}
