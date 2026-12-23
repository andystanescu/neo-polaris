export function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

// PNG and ICO entries are already compressed. Store them as-is in a standard ZIP.
export async function zipFiles(files: readonly { name: string; blob: Blob }[]) {
  const encoder = new TextEncoder()
  const contents: BlobPart[] = [], directory: BlobPart[] = []
  let offset = 0, directorySize = 0
  for (const { name, blob } of files) {
    const filename = encoder.encode(name)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const local = new Uint8Array(30 + filename.length)
    const localHeader = new DataView(local.buffer)
    localHeader.setUint32(0, 0x04034b50, true)
    localHeader.setUint16(4, 20, true)
    localHeader.setUint16(6, 0x800, true) // UTF-8 filename
    localHeader.setUint16(12, 0x21, true) // 1 January 1980
    localHeader.setUint32(14, crc32(bytes), true)
    localHeader.setUint32(18, bytes.length, true)
    localHeader.setUint32(22, bytes.length, true)
    localHeader.setUint16(26, filename.length, true)
    local.set(filename, 30)

    const central = new Uint8Array(46 + filename.length)
    const centralHeader = new DataView(central.buffer)
    centralHeader.setUint32(0, 0x02014b50, true)
    centralHeader.setUint16(4, 20, true)
    central.set(local.subarray(4, 28), 6)
    centralHeader.setUint32(42, offset, true)
    central.set(filename, 46)
    contents.push(local, bytes)
    directory.push(central)
    offset += local.length + bytes.length
    directorySize += central.length
  }
  const end = new Uint8Array(22)
  const endRecord = new DataView(end.buffer)
  endRecord.setUint32(0, 0x06054b50, true)
  endRecord.setUint16(8, files.length, true)
  endRecord.setUint16(10, files.length, true)
  endRecord.setUint32(12, directorySize, true)
  endRecord.setUint32(16, offset, true)
  return new Blob([...contents, ...directory, end], { type: 'application/zip' })
}
