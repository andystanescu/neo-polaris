import assert from 'node:assert/strict'
import { test } from 'node:test'
import { faviconIco, faviconPngSizes } from '../src/domain/favicon-files.ts'
import { zipFiles } from '../src/domain/zip-files.ts'

test('favicon ICO directory points to each included PNG image at the correct offset', async () => {
  const png16 = Uint8Array.of(137, 80, 78, 71, 16)
  const png32 = Uint8Array.of(137, 80, 78, 71, 32, 0)
  const images = [{ size: 16, png: png16.buffer }, { size: 32, png: png32.buffer }]
  const buffer = await faviconIco(images).arrayBuffer()
  const view = new DataView(buffer)
  assert.deepEqual(faviconPngSizes, [16, 32, 180])
  assert.equal(view.getUint16(2, true), 1)
  assert.equal(view.getUint16(4, true), 2)
  for (const [index, image] of images.entries()) {
    const entry = 6 + index * 16
    assert.equal(view.getUint8(entry), image.size)
    assert.equal(view.getUint8(entry + 1), image.size)
    assert.equal(view.getUint16(entry + 6, true), 32)
    const start = view.getUint32(entry + 12, true)
    assert.deepEqual(buffer.slice(start, start + view.getUint32(entry + 8, true)), image.png)
  }
})

test('favicon archive records preserve both theme directories and match the file payloads', async () => {
  const filenames = ['light', 'dark'].flatMap(mode =>
    ['favicon.svg', ...faviconPngSizes.map(size => `favicon-${size}.png`), 'favicon.ico'].map(name => `${mode}/${name}`))
  const payload = '123456789'
  const zip = await zipFiles(filenames.map(name => ({ name, blob: new Blob([payload]) })))
  const buffer = await zip.arrayBuffer()
  const view = new DataView(buffer)
  const readText = (start, length) => new TextDecoder().decode(buffer.slice(start, start + length))
  const end = buffer.byteLength - 22
  assert.equal(view.getUint32(end, true), 0x06054b50)
  assert.equal(view.getUint16(end + 10, true), filenames.length)
  let central = view.getUint32(end + 16, true)
  for (const name of filenames) {
    assert.equal(view.getUint32(central, true), 0x02014b50)
    assert.equal(readText(central + 46, view.getUint16(central + 28, true)), name)
    const local = view.getUint32(central + 42, true)
    assert.equal(view.getUint32(local, true), 0x04034b50)
    assert.equal(view.getUint32(local + 14, true), 0xcbf43926)
    assert.equal(readText(local + 30 + name.length, view.getUint32(local + 18, true)), payload)
    central += 46 + name.length
  }
  assert.equal(central, end)
})
