import type { LogoAsset } from '../domain/branding.ts'
import { inspectLogoSvg, parseLogoSvg, recolourLogoSvg, squareLogoSvg } from './branding-svg.ts'

export const logoFileTypes = '.svg,image/svg+xml'
const svgType = 'image/svg+xml'

function requestAsset<T>(mode: IDBTransactionMode, query: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open('polaris-branding', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('artwork')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const transaction = db.transaction('artwork', mode)
        const request = query(transaction.objectStore('artwork'))
        transaction.oncomplete = () => { db.close(); resolve(request.result) }
        transaction.onabort = () => { db.close(); reject(transaction.error) }
      } catch (error) { db.close(); reject(error) }
    }
  })
}

export function readLogoAsset(asset: LogoAsset) {
  return requestAsset<Blob | undefined>('readonly', store => store.get(asset.id))
}

export function clearStoredLogoAssets() {
  return requestAsset('readwrite', store => store.clear())
}

export function logoDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function storeLogoAsset(file: File, signal: AbortSignal): Promise<LogoAsset> {
  if (!file.name.toLowerCase().endsWith('.svg')) throw new Error('Choose an SVG. Export the logo as vector artwork from your design tool.')
  if (!file.size || file.size > 1024 * 1024) throw new Error('Choose a nonempty SVG up to 1 MB.')
  const root = parseLogoSvg(await file.text())
  const analysis = inspectLogoSvg(root, file.size)
  const blob = new Blob([new XMLSerializer().serializeToString(root)], { type: svgType })
  const url = URL.createObjectURL(blob)
  const image = new Image()
  try {
    image.src = url
    await image.decode().catch(() => { throw new Error('Choose an image the browser can display.') })
    signal.throwIfAborted()
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
    const id = svgType + ':' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    signal.throwIfAborted()
    try { await requestAsset('readwrite', store => store.put(blob, id)) }
    catch { throw new Error('This browser could not store the artwork. Check the available storage and try again.') }
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('The SVG needs nonzero dimensions.')
    return { id, filename: file.name, width: image.naturalWidth, height: image.naturalHeight, analysis }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function logoAssetBlob(asset: LogoAsset, colours: Readonly<Record<string, string>> = {}) {
  const file = await readLogoAsset(asset)
  if (!file) throw new Error('Logo artwork unavailable in this browser.')
  if (file.type !== svgType || !asset.analysis || !Object.keys(colours).length) return file
  const source = recolourLogoSvg(parseLogoSvg(await file.text()), colours)
  return new Blob([source], { type: svgType })
}

export async function logoAssetData(asset: LogoAsset, colours: Readonly<Record<string, string>> = {}) {
  return logoDataUrl(await logoAssetBlob(asset, colours))
}

export async function padSmallLogo(asset: LogoAsset) {
  const file = await readLogoAsset(asset)
  if (!file) throw new Error('Logo artwork unavailable in this browser.')
  const square = squareLogoSvg(parseLogoSvg(await file.text()), asset.width, asset.height)
  return storeLogoAsset(new File([square], asset.filename, { type: svgType }), new AbortController().signal)
}
