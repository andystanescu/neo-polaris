import type { ColourToken, Foundations } from './foundations.ts'
import type { SemanticGroupNames } from './semantic-colour-groups.ts'
import type { Documentation } from './documentation.ts'

export const shadeSteps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const
export const primitiveShadeSteps = [0, ...shadeSteps] as const
export type Shade = typeof primitiveShadeSteps[number]
export type Colours = Foundations['colours']
export type Palette = { id: string; shades: Partial<Record<Shade, string>> }
export function paletteShadeSteps(palette: Palette): readonly Shade[] {
  return palette.shades[0] === undefined ? shadeSteps : primitiveShadeSteps
}
export type RampMethod = 'oklch' | 'srgb'
export type ColourSettings = {
  locks: readonly ColourToken[]
  methods: Readonly<Partial<Record<string, RampMethod>>>
  names: Readonly<Partial<Record<string, string>>>
  bindings: SemanticBindings
  groups: SemanticGroupNames
  excludedPairs?: readonly string[]
  documentation?: Documentation
}
export type ColourHistory = {
  savedAt: string; updatedAt?: string; incomplete?: boolean; colours: Colours; settings?: ColourSettings
  publication?: { at: string; acknowledgedFailures: number }
}
export type ColourWorkingDraft = ColourSettings & { colours: Colours; restored?: true }

export function recordColourRevision(history: readonly ColourHistory[], revision: ColourHistory): readonly ColourHistory[] {
  const previous = history[0]
  if (!previous?.incomplete || previous.publication) return [revision, ...history]
  return [{ ...revision, savedAt: previous.savedAt, updatedAt: revision.savedAt }, ...history.slice(1)]
}

export function isShadeLocked(palette: Palette, shade: Shade, locks: ReadonlySet<ColourToken>) {
  return shade !== 500 && Boolean(palette.shades[shade]) &&
    (!palette.shades[500] || locks.has(`colour.${palette.id}.${shade}`))
}

export function paletteTokens(id: string): ReadonlySet<ColourToken> {
  return new Set(primitiveShadeSteps.map(shade => `colour.${id}.${shade}` as const))
}

export function primitiveShadeParts(token: string) {
  const match = /^colour\.(.+)\.(\d+)$/.exec(token)
  const shade = primitiveShadeSteps.find(step => step === Number(match?.[2]))
  if (match?.[1] && shade !== undefined) return { palette: match[1], shade }
}

export function canonicalColourToken(name: string): ColourToken {
  const path = name.trim().replace(/\s*[./]\s*/g, '.').replace(/^(?:colou?rs?\.)+/i, '')
  return `colour.${path}`
}

export function colourTokenPath(token: ColourToken) {
  return canonicalColourToken(token).slice('colour.'.length).replaceAll('.', '/')
}

export function normaliseHex(value: string) {
  const hex = value.trim().replace(/^#/, '')
  if (!/^(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) return undefined
  return '#' + (hex.length === 3 ? [...hex].map(digit => digit.repeat(2)).join('') : hex).toUpperCase()
}

export function splitColours(colours: Colours) {
  const palettes = new Map<string, Palette>()
  const semantic: [ColourToken, string][] = []
  for (const [token, value] of Object.entries(colours)) {
    if (value === undefined) continue
    const parts = primitiveShadeParts(token)
    if (!parts) {
      semantic.push([token as ColourToken, value])
      continue
    }
    const { palette: id, shade } = parts
    const palette = palettes.get(id) ?? { id, shades: {} }
    palette.shades[shade] = value
    palettes.set(id, palette)
  }
  return { palettes: [...palettes.values()], semantic }
}

export function lockedShadeTokens(colours: Colours, locks: readonly ColourToken[] = []): ColourToken[] {
  const locksByToken = new Set(locks)
  return splitColours(colours).palettes.flatMap(palette =>
    paletteShadeSteps(palette).filter(shade => isShadeLocked(palette, shade, locksByToken))
      .map(shade => `colour.${palette.id}.${shade}` as const))
}

export function restoreColourRevision(revision: ColourHistory, current: ColourSettings): ColourWorkingDraft {
  const colours = revision.colours
  if (revision.settings) return { colours, ...revision.settings, restored: true }

  // Older revisions recorded values only. Keep current settings that fit those values.
  const { palettes, semantic } = splitColours(colours)
  const bindings: Partial<Record<ColourToken, SemanticBindings[ColourToken]>> = {}
  for (const [token, hex] of semantic) {
    const mapping = current.bindings[token]
    if (!mapping?.light || colours[mapping.light]?.toUpperCase() !== hex.toUpperCase()) continue
    const { light, dark, background } = mapping
    bindings[token] = {
      light, ...(dark && colours[dark] ? { dark } : {}),
      ...(background && colours[background] ? { background } : {}),
    }
  }
  const ids = new Set(palettes.map(palette => palette.id))
  return {
    colours, bindings, restored: true, groups: current.groups,
    locks: lockedShadeTokens(colours, current.locks),
    methods: Object.fromEntries(Object.entries(current.methods).filter(([id]) => ids.has(id))),
    names: Object.fromEntries(Object.entries(current.names).filter(([id]) => ids.has(id))),
  }
}

export function displayPalette(id: string) {
  return id.replace(/[._-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase())
}

function channels(hex: string) {
  const raw = hex.slice(1)
  const expanded = raw.length < 5 ? [...raw].map(digit => digit.repeat(2)).join('') : raw
  return [0, 2, 4].map(i => parseInt(expanded.slice(i, i + 2), 16) / 255) as [number, number, number]
}

function linearize(value: number) {
  return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
}

function linearRgb(lightness: number, a: number, b: number) {
  const l = (lightness + .3963377774 * a + .2158037573 * b) ** 3
  const m = (lightness - .1055613458 * a - .0638541728 * b) ** 3
  const s = (lightness - .0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621*l - 3.3077115913*m + .2309699292*s,
    -1.2684380046*l + 2.6097574011*m - .3413193965*s,
    -.0041960863*l - .7034186147*m + 1.707614701*s]
}

export function hexToOklab(hex: string) {
  const [red, green, blue] = channels(hex).map(linearize) as [number, number, number]
  const l = Math.cbrt(.4122214708*red + .5363325363*green + .0514459929*blue)
  const m = Math.cbrt(.2119034982*red + .6806995451*green + .1073969566*blue)
  const s = Math.cbrt(.0883024619*red + .2817188376*green + .6299787005*blue)
  const baseLightness = .2104542553*l + .793617785*m - .0040720468*s
  const a = 1.9779984951*l - 2.428592205*m + .4505937099*s
  const b = .0259040371*l + .7827717662*m - .808675766*s
  return { lightness: baseLightness, a, b }
}

export function hexToOklch(hex: string) {
  const { lightness, a, b } = hexToOklab(hex)
  const chroma = Math.hypot(a, b)
  return { lightness, chroma, hue: chroma < .00001 ? 0 : (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 }
}

export function generateRamp(hex: string, method: RampMethod = 'oklch') {
  if (method === 'srgb') {
    const rgb = channels(hex)
    return Object.fromEntries(shadeSteps.map((shade, index) => {
      const distance = Math.abs(index - 5) / 5
      const endpoint = shade < 500 ? 1 : 0
      const colour = rgb.map(channel => Math.round(255 * (channel + (endpoint - channel) * distance))
        .toString(16).padStart(2, '0')).join('')
      return [shade, '#' + colour.toUpperCase()]
    })) as Record<Shade, string>
  }
  const { lightness: baseLightness, a, b } = hexToOklab(hex)
  return Object.fromEntries(shadeSteps.map((shade, index) => {
    if (shade === 500) return [shade, hex.toUpperCase()]
    const amount = Math.abs(index - 5) / 5
    const end = shade < 500 ? Math.max(.975, baseLightness) : Math.min(.18, baseLightness)
    const lightness = baseLightness + (end - baseLightness) * amount
    // Reducing chroma keeps the hue as the shade approaches the sRGB gamut boundary.
    let low = 0
    let high = 1 - amount * .8
    for (let iteration = 0; iteration < 16; iteration++) {
      const chroma = (low + high) / 2
      if (linearRgb(lightness, a * chroma, b * chroma).every(value => value >= 0 && value <= 1)) low = chroma
      else high = chroma
    }
    const value = linearRgb(lightness, a * low, b * low).map(channel => {
      const encoded = channel <= .0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - .055
      return Math.round(Math.max(0, Math.min(1, encoded)) * 255).toString(16).padStart(2, '0')
    }).join('')
    return [shade, '#' + value.toUpperCase()]
  })) as Record<Shade, string>
}

export function contrastRatio(foreground: string, background: string, underlay?: string) {
  const hex = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i
  if (!hex.test(foreground) || !hex.test(background)) return undefined
  function alpha(colour: string) {
    return colour.length === 5 ? parseInt(colour.slice(-1), 16) / 15
      : colour.length === 9 ? parseInt(colour.slice(-2), 16) / 255 : 1
  }
  const backgroundOpacity = alpha(background)
  if (backgroundOpacity !== 1 && (!underlay || !hex.test(underlay) || alpha(underlay) !== 1)) return undefined
  function luminance(colour: number[]) {
    const [r, g, b] = colour.map(linearize) as [number, number, number]
    return .2126 * r + .7152 * g + .0722 * b
  }
  const backdrop = channels(background)
  if (backgroundOpacity !== 1 && underlay) {
    const surface = channels(underlay)
    for (const [index, channel] of backdrop.entries()) backdrop[index] = backgroundOpacity * channel + (1 - backgroundOpacity) * surface[index]!
  }
  const opacity = alpha(foreground)
  const composite = channels(foreground).map((channel, index) => opacity * channel + (1 - opacity) * backdrop[index]!)
  const light = luminance(composite), dark = luminance(backdrop)
  return (Math.max(light, dark) + .05) / (Math.min(light, dark) + .05)
}

export function shadeContrastRating(ratio: number) {
  return ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'Large' : 'Low'
}

export type SemanticBindings = Readonly<Partial<Record<ColourToken, {
  light?: ColourToken; dark?: ColourToken; direct?: string; darkDirect?: string; background?: ColourToken
}>>>

export function colourReactSource(colours: Colours, bindings: SemanticBindings) {
  function tokens(mode: 'light' | 'dark') {
    const values = resolveSemanticColours(colours, bindings, mode)
    return Object.fromEntries(Object.entries(values).map(([token, value]) => {
      const path = colourTokenPath(token as ColourToken)
      return ['colour/' + path, values[`colour.${path.replaceAll('/', '.')}`] ?? value]
    }))
  }
  let source = 'export const colours = ' + JSON.stringify(tokens('light'), null, 2) + ' as const\n'
  if (Object.values(bindings).some(mapping => mapping?.dark || mapping?.darkDirect)) {
    source += '\nexport const darkColours = ' + JSON.stringify(tokens('dark'), null, 2) + ' as const\n'
  }
  return source
}

export function resolveSemanticColours(colours: Colours, bindings: SemanticBindings, mode: 'light' | 'dark' = 'light'): Colours {
  const next = { ...colours }
  for (const [token, mapping] of Object.entries(bindings)) {
    const light = (mapping?.light && colours[mapping.light]) ?? mapping?.direct
    const value = mode === 'dark' ? (mapping?.dark && colours[mapping.dark]) ?? mapping?.darkDirect ?? light : light
    if (value) next[token as ColourToken] = value
  }
  return next
}
