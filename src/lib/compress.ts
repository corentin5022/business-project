import { zipSync } from 'fflate'

// Compression faite dans le navigateur, AVANT l'envoi (ou sur un fichier déjà stocké) : rien ne passe par un serveur tiers.
//  - images (JPEG, PNG, WebP, BMP) : réduites à 2560 px max puis ré-encodées (gain typique 50 à 90 %)
//  - autres fichiers : archive .zip (utile surtout pour le texte, CSV, JSON… ; les PDF, Word, Excel, vidéos sont déjà compressés)
const KEY = 'bp-compress-images'
export const compressionEnabled = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
export const setCompressionEnabled = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* ignoré */ } }

const MIN_GAIN = 0.9 // on ne garde le résultat que s'il fait au plus 90 % de l'original
export const IMAGE_MIN_BYTES = 300 * 1024

export const isCompressibleImage = (mime: string | null | undefined) => /^image\/(jpeg|png|webp|bmp)$/.test(mime ?? '')

const swapExt = (name: string, ext: string) => (/\.[^./\\]+$/.test(name) ? name.replace(/\.[^./\\]+$/, '.' + ext) : name + '.' + ext)

function toBlob(canvas: HTMLCanvasElement | OffscreenCanvas, type: string, quality: number): Promise<Blob | null> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality }).catch(() => null)
  return new Promise((res) => canvas.toBlob(res, type, quality))
}

function hasTransparency(bitmap: ImageBitmap): boolean {
  const c = document.createElement('canvas')
  c.width = c.height = 48
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0, 48, 48)
  const d = ctx.getImageData(0, 0, 48, 48).data
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true
  return false
}

export type Compressed = { blob: Blob; name: string; type: string }

// Réduit et ré-encode une image. Retourne null si le gain est trop faible ou si ce n'est pas possible.
export async function compressImage(src: Blob, name: string, opts: { maxSide?: number; quality?: number } = {}): Promise<Compressed | null> {
  const maxSide = opts.maxSide ?? 2560
  const quality = opts.quality ?? 0.82
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(src, { imageOrientation: 'from-image' }) } catch { return null }
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, 0, w, h)
    const isJpeg = src.type === 'image/jpeg'
    const alpha = !isJpeg && hasTransparency(bitmap)
    let out: Blob | null = null
    let type = ''
    if (isJpeg) { out = await toBlob(canvas, 'image/jpeg', quality); type = 'image/jpeg' }
    else {
      out = await toBlob(canvas, 'image/webp', quality + 0.03)
      type = 'image/webp'
      if (!out || out.type !== 'image/webp') { // navigateur sans encodeur WebP
        if (alpha) return null
        out = await toBlob(canvas, 'image/jpeg', quality); type = 'image/jpeg'
      }
    }
    if (!out || out.size >= src.size * MIN_GAIN) return null
    return { blob: out, type, name: swapExt(name, type === 'image/webp' ? 'webp' : 'jpg') }
  } finally { bitmap.close() }
}

// Archive .zip d'un fichier. Retourne null si le gain est inférieur à 10 %.
export async function zipBlob(src: Blob, name: string): Promise<Compressed | null> {
  const data = new Uint8Array(await src.arrayBuffer())
  const zipped = zipSync({ [name]: data }, { level: 9 })
  const blob = new Blob([zipped as BlobPart], { type: 'application/zip' })
  if (blob.size >= src.size * MIN_GAIN) return null
  return { blob, type: 'application/zip', name: name + '.zip' }
}

export type Prepared = { file: File; originalSize: number; method: 'image' | 'zip' | null }

// Prépare un fichier à l'envoi : compresse les images (si l'option est active) et, au-delà de la limite, tente un .zip.
export async function prepareForUpload(file: File, maxBytes: number): Promise<Prepared> {
  let f = file
  let method: Prepared['method'] = null
  if (compressionEnabled() && isCompressibleImage(file.type) && file.size >= IMAGE_MIN_BYTES) {
    const c = await compressImage(file, file.name)
    if (c) { f = new File([c.blob], c.name, { type: c.type }); method = 'image' }
  }
  if (f.size > maxBytes) {
    const z = await zipBlob(f, f.name)
    if (z) { f = new File([z.blob], z.name, { type: z.type }); method = 'zip' }
  }
  return { file: f, originalSize: file.size, method }
}
