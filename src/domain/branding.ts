export const brandingRoute = '#foundations/branding'
export const logoModes = [
  { id: 'light', label: 'Light mode', description: 'Primary artwork, also used in dark mode when there is no dark logo.' },
  { id: 'dark', label: 'Dark mode', description: 'Optional artwork for dark backgrounds.' },
] as const
export type LogoMode = typeof logoModes[number]['id']
export type LogoAsset = {
  id: string; filename: string; width: number; height: number
  analysis?: { bytes: number; paints: Record<string, number>; text: boolean; thinStroke: boolean }
}
export type LogoMatch = { token: string; automatic?: true } | 'fixed'
export type LogoTokens = Readonly<Record<string, { light: string; dark: string; semantic: boolean }>>
export const brandingSurfaces = { light: '#FBF8F3', dark: '#0B1424' } as const
export type Branding = {
  name: string
  alt: string
  width: number | null
  clearSpace: number | null
  artwork: Partial<Record<LogoMode, LogoAsset>>
  small?: LogoAsset | undefined
  matches?: Record<string, LogoMatch>
  documentation?: Documentation
}
export type BrandingVersion = { savedAt: string; publishedAt?: string; branding: Branding }
export const emptyBranding: Branding = { name: '', alt: '', width: null, clearSpace: null, artwork: {} }

export function brandLogo(branding: Branding, mode: LogoMode) {
  return branding.artwork[mode] ?? branding.artwork.light
}

export function brandingIssues(branding: Branding) {
  return [
    !branding.artwork.light ? 'Upload a primary logo so it can be shown in light mode.' : undefined,
    !branding.small ? 'Upload a small logo for the browser tab and collapsed navigation.' : undefined,
    branding.small && branding.small.width !== branding.small.height ? 'The small logo is not square.' : undefined,
    !branding.alt.trim() ? 'Add alternative text for places where the logo identifies the brand.' : undefined,
  ]
}

export function brandingTokens(colours: Colours, bindings: SemanticBindings): LogoTokens {
  const light = resolveSemanticColours(colours, bindings, 'light')
  const dark = resolveSemanticColours(colours, bindings, 'dark')
  return Object.fromEntries(Object.entries(light).flatMap(([token, value]) => {
    const normalize = (hex?: string) => {
      if (!hex || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) return undefined
      return (hex.length === 4 ? '#' + [...hex.slice(1)].map(channel => channel.repeat(2)).join('') : hex).toUpperCase()
    }
    const lightValue = normalize(value), darkValue = normalize(dark[token as keyof Colours])
    if (!lightValue || !darkValue) return []
    return [[token, { light: lightValue, dark: darkValue, semantic: Object.hasOwn(bindings, token) }]]
  }))
}

export function suggestLogoToken(paint: string, tokens: LogoTokens) {
  const lab = hexToOklab(paint)
  return Object.entries(tokens).flatMap(([token, value]) => {
    const distance = Math.min(...[value.light, value.dark].map(hex => {
      const other = hexToOklab(hex)
      return Math.hypot(lab.lightness - other.lightness, lab.a - other.a, lab.b - other.b) * 100
    }))
    if (distance > 3) return []
    return [{ token, distance, semantic: value.semantic }]
  }).sort((a, b) => Number(b.distance === 0) - Number(a.distance === 0) ||
    Number(b.semantic) - Number(a.semantic) || a.distance - b.distance || a.token.localeCompare(b.token))[0]
}

export function logoPaints(branding: Branding, file: 'both' | 'full' | 'small' = 'both') {
  const assets = [
    ...(file !== 'small' ? [branding.artwork.light, branding.artwork.dark] : []),
    ...(file !== 'full' ? [branding.small] : []),
  ]
  const paints = new Map<string, number>()
  for (const asset of assets) for (const [hex, count] of Object.entries(asset?.analysis?.paints ?? {})) {
    paints.set(hex, (paints.get(hex) ?? 0) + count)
  }
  return paints
}

export function resolvedLogoPaints(branding: Branding, tokens: LogoTokens, mode: LogoMode) {
  return Object.fromEntries(Object.entries(branding.matches ?? {}).flatMap(([hex, match]) => {
    const value = match === 'fixed' ? undefined : tokens[match.token]?.[mode]
    return value ? [[hex, value]] : []
  }))
}

export function logoColourReview(hex: string, branding: Branding, tokens: LogoTokens) {
  const match = branding.matches?.[hex]
  const mapped = match && match !== 'fixed' ? tokens[match.token] : undefined
  const light = mapped?.light ?? hex
  const dark = mapped?.dark ?? hex
  return { match, mapped, light, dark, lightRatio: contrastRatio(light, brandingSurfaces.light), darkRatio: contrastRatio(dark, brandingSurfaces.dark) }
}

type ExportLogo = { src: string; width: number; height: number }
export function brandingReactSource(branding: Branding, artwork: Partial<Record<LogoMode, ExportLogo>>, marks?: Partial<Record<LogoMode, ExportLogo>>) {
  return `import React from 'react'

export const branding = ${JSON.stringify({ name: branding.name, alt: branding.alt, width: branding.width, clearSpace: branding.clearSpace, artwork, marks }, null, 2)}

export function BrandLogo({ mode = 'light', small = false, alt = branding.alt || branding.name, width = small ? undefined : branding.width, clearSpace = small ? 0 : branding.clearSpace } = {}) {
  const set = small ? branding.marks : branding.artwork
  const logo = set?.[mode] ?? set?.light
  if (!logo) return null
  return <span style={{ display: 'inline-block', padding: clearSpace ?? 0 }}>
    <img src={logo.src} alt={alt} width={logo.width} height={logo.height}
      style={{ display: 'block', maxWidth: '100%', width: width ?? undefined, height: 'auto' }} />
  </span>
}
`
}
import { contrastRatio, hexToOklab, resolveSemanticColours, type Colours, type SemanticBindings } from './colours.ts'
import type { Documentation } from './documentation.ts'

