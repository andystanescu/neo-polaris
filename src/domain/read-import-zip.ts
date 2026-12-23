import { crc32 } from './zip-files.ts'

export const maxBundleSize = 25_000_000
const maxEntrySize = 5_000_000
const invalid = () => new Error('This ZIP is invalid or uses an unsupported ZIP format.')

export function bundlePath(name: string) {
  if (!name || name.includes('\\') || /[:\x00-\x1f]/.test(name)
    || name.split('/').some(part => !part || part === '.' || part === '..')) return
  return name
}

export async function readImportZip(file: Blob, signal: AbortSignal) {
  if (file.size > maxBundleSize) throw new Error('Choose a ZIP up to 25 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const view = new DataView(bytes.buffer)
  const u16 = (offset: number) => view.getUint16(offset, true)
  const u32 = (offset: number) => view.getUint32(offset, true)
  let end = bytes.length - 22
  for (; end >= Math.max(0, bytes.length - 65_557); end--) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length) break
  }
  if (end < Math.max(0, bytes.length - 65_557) || u16(end + 4) || u16(end + 6)) throw invalid()
  const count = u16(end + 10), directory = u32(end + 16)
  if (count > 1000 || count !== u16(end + 8) || directory + u32(end + 12) !== end) throw invalid()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const paths = new Set<string>()
  const entries = new Map<string, File>()
  let at = directory
  let total = 0
  for (let index = 0; index < count; index++) {
    signal.throwIfAborted()
    if (at + 46 > end || u32(at) !== 0x02014b50) throw invalid()
    const flags = u16(at + 8), method = u16(at + 10), crc = u32(at + 16)
    const packed = u32(at + 20), size = u32(at + 24), offset = u32(at + 42)
    const nameLength = u16(at + 28), next = at + 46 + nameLength + u16(at + 30) + u16(at + 32)
    if (next > end || flags & 1 || u16(at + 34)) throw invalid()
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength))
    at = next
    const folder = name.endsWith('/')
    const path = bundlePath(folder ? name.slice(0, -1) : name)
    if (!path || paths.has(path.toLowerCase())) throw new Error('The ZIP contains an invalid or duplicate file path.')
    paths.add(path.toLowerCase())
    if (folder || !/\.(json|svg|css)$/i.test(path) || path.startsWith('__MACOSX/')) continue
    total += size
    if (total > maxBundleSize || size > maxEntrySize) throw new Error('The files inside this ZIP exceed the import size limits.')
    if (offset + 30 > directory || u32(offset) !== 0x04034b50 || u16(offset + 8) !== method || flags !== u16(offset + 6)) throw invalid()
    const nameEnd = offset + 30 + u16(offset + 26)
    const data = nameEnd + u16(offset + 28)
    if (data + packed > directory || decoder.decode(bytes.subarray(offset + 30, nameEnd)) !== name) throw invalid()
    const payload = bytes.subarray(data, data + packed)
    let content = payload
    if (method === 8) {
      const reader = new Blob([payload]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      content = new Uint8Array(size)
      let length = 0
      try {
        while (true) {
          signal.throwIfAborted()
          const chunk = await reader.read()
          if (chunk.done) break
          if (length + chunk.value.length > size) throw invalid()
          content.set(chunk.value, length)
          length += chunk.value.length
        }
        if (length !== size) throw invalid()
      } finally { await reader.cancel().catch(() => {}) }
    } else if (method !== 0) throw invalid()
    if (content.length !== size || crc32(content) !== crc) throw invalid()
    entries.set(path, new File([content], path.split('/').at(-1)!))
  }
  if (at !== end) throw invalid()
  return entries
}
