import { logoModes, resolvedLogoPaints, type Branding, type LogoTokens } from '../domain/branding.ts'
import { faviconIco, faviconPngSizes } from '../domain/favicon-files.ts'
import { zipFiles } from '../domain/zip-files.ts'
import { logoAssetBlob } from './branding-assets.ts'
import { parseLogoSvg, squareLogoSvg } from './branding-svg.ts'
import { downloadBlob } from './download-file.ts'

async function faviconPngs(svg: Blob) {
  const url = URL.createObjectURL(svg)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return await Promise.all(faviconPngSizes.map(size => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const context = canvas.getContext('2d')
      if (!context) throw new Error('This browser could not render the favicon.')
      context.drawImage(image, 0, 0, size, size)
      return new Promise<{ size: number; blob: Blob }>((resolve, reject) => {
        canvas.toBlob(blob => {
          if (blob) resolve({ size, blob })
          else reject(new Error(`Could not create the ${size} px PNG.`))
        }, 'image/png')
      })
    }))
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function downloadPublishedFavicon(branding: Branding, tokens: LogoTokens) {
  const asset = branding.small
  if (!asset) return
  const sets = await Promise.all(logoModes.map(async ({ id: mode }) => {
    const artwork = await logoAssetBlob(asset, resolvedLogoPaints(branding, tokens, mode))
    const root = parseLogoSvg(await artwork.text())
    const svg = new Blob([squareLogoSvg(root, asset.width, asset.height)], { type: 'image/svg+xml' })
    const images = await faviconPngs(svg)
    const ico = faviconIco(await Promise.all(images.filter(({ size }) => size === 16 || size === 32)
      .map(async ({ size, blob }) => ({ size, png: await blob.arrayBuffer() }))))
    return [
      { name: `${mode}/favicon.svg`, blob: svg },
      ...images.map(({ size, blob }) => ({ name: `${mode}/favicon-${size}.png`, blob })),
      { name: `${mode}/favicon.ico`, blob: ico },
    ]
  }))
  downloadBlob('favicon.zip', await zipFiles(sets.flat()))
}
