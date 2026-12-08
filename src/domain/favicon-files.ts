export const faviconPngSizes = [16, 32, 180] as const

export function faviconIco(images: readonly { size: number; png: ArrayBuffer }[]) {
  const directory = new Uint8Array(6 + 16 * images.length)
  const view = new DataView(directory.buffer)
  view.setUint16(2, 1, true)
  view.setUint16(4, images.length, true)
  let offset = directory.byteLength
  for (const [index, { size, png }] of images.entries()) {
    const entry = 6 + index * 16
    view.setUint8(entry, size)
    view.setUint8(entry + 1, size)
    view.setUint16(entry + 4, 1, true)
    view.setUint16(entry + 6, 32, true)
    view.setUint32(entry + 8, png.byteLength, true)
    view.setUint32(entry + 12, offset, true)
    offset += png.byteLength
  }
  return new Blob([directory, ...images.map(({ png }) => png)], { type: 'image/x-icon' })
}
