// Preparación de fotos de productos en el navegador (antes de guardarlas o subirlas)
import { ReglaNegocioError } from '../services/common'

const LADO_MAXIMO = 800 // px: suficiente para tarjetas y detalle, y archivos livianos (~60-150 KB)
const PESO_MAXIMO_ORIGINAL = 15 * 1024 * 1024

/** Reduce la foto a 800 px como máximo y la convierte a JPEG (fondo blanco si tenía transparencia). */
export async function prepararImagen(archivo: File): Promise<Blob> {
  if (!archivo.type.startsWith('image/')) throw new ReglaNegocioError('El archivo debe ser una imagen (JPG, PNG o WebP).')
  if (archivo.size > PESO_MAXIMO_ORIGINAL) throw new ReglaNegocioError('La imagen pesa más de 15 MB; elige una más liviana.')
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(archivo)
  } catch {
    throw new ReglaNegocioError('No se pudo leer la imagen. Prueba con un archivo JPG o PNG.')
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * escala)
  canvas.height = Math.round(bmp.height * escala)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return new Promise((ok, mal) =>
    canvas.toBlob((b) => (b ? ok(b) : mal(new ReglaNegocioError('No se pudo procesar la imagen.'))), 'image/jpeg', 0.85))
}

/** Convierte la foto a data URL (modo demostración: se guarda en el navegador). */
export function aDataUrl(blob: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader()
    r.onload = () => ok(r.result as string)
    r.onerror = () => mal(new ReglaNegocioError('No se pudo leer la imagen.'))
    r.readAsDataURL(blob)
  })
}
