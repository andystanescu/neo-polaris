import { matrixPairKey, type MatrixMode } from '../domain/contrast-matrix.ts'
import type { ColourToken } from '../domain/foundations.ts'

export function contrastPairHref(foreground: ColourToken, background: ColourToken, mode: MatrixMode) {
  return `#foundations/colours/contrast/${mode}:${encodeURIComponent(matrixPairKey(foreground, background))}`
}

export function semanticTokenHref(token: ColourToken) {
  return `#foundations/colours/${encodeURIComponent(token)}`
}

export function readContrastPairLocation(section: string | undefined) {
  const match = /^(light|dark):(.+)$/.exec(section ?? '')
  if (!match) return
  try {
    const key = decodeURIComponent(match[2]!)
    const pair: unknown = JSON.parse(key)
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(token => typeof token === 'string' && token.startsWith('colour.'))) return
    return { mode: match[1] as MatrixMode, key, foreground: pair[0] as ColourToken }
  } catch { return undefined }
}
