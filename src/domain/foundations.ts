export type ColourToken = `colour.${string}`
export type SpacingToken = `spacing.${string}`
export type RadiusToken = `radius.${string}`
export type SizeToken = `size.${string}`
export type BreakpointToken = `breakpoint.${string}`

export type TypographyToken = {
  fontFamily?: string
  fontSize?: number
  fontWeight?: number
  lineHeight?: number
  lineHeightUnit?: 'px'
  letterSpacing?: number
  fontStyle?: 'normal' | 'italic' | 'oblique'
}

type TokenFoundations = {
  readonly colours: Readonly<Partial<Record<ColourToken, string>>>
  readonly spacing: Readonly<Partial<Record<SpacingToken, number>>>
  readonly radii: Readonly<Partial<Record<RadiusToken, number>>>
  readonly breakpoints: Readonly<Partial<Record<BreakpointToken, number>>>
}

export type Foundations = TokenFoundations & {
  readonly elevation?: Readonly<Record<string, string>>
  readonly typography?: Readonly<Record<string, TypographyToken>>
  readonly sizes?: Readonly<Record<string, number>>
  readonly icons?: Readonly<Record<string, string>>
}

export type FoundationKind = keyof TokenFoundations
export type FoundationValue = string | number | TypographyToken

export function describeTypography(value: TypographyToken) {
  return [value.fontFamily, value.fontSize !== undefined && `${value.fontSize}px size`,
    value.fontWeight !== undefined && `weight ${value.fontWeight}`,
    value.lineHeight !== undefined && `${value.lineHeight}${value.lineHeightUnit ?? ''} line height`,
    value.letterSpacing !== undefined && `${value.letterSpacing}px letter spacing`, value.fontStyle]
    .filter(Boolean).join(' · ')
}

export type PropertyValue =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'colours'; readonly token: ColourToken }
  | { readonly kind: 'spacing'; readonly token: SpacingToken }
  | { readonly kind: 'radii'; readonly token: RadiusToken }
  | { readonly kind: 'sizes'; readonly token: SizeToken }
  | { readonly kind: 'elevation'; readonly token: string }
  | { readonly kind: 'typography'; readonly token: string }

export function listFoundationOptions(foundations: Foundations, kind: FoundationKind | 'sizes' | 'elevation' | 'typography') {
  const options = Object.entries(foundations[kind] ?? {}).map(([token, value]) => ({ token, value }))
  if (kind === 'spacing' || kind === 'sizes' || kind === 'radii' || kind === 'breakpoints') {
    options.sort((a, b) => (typeof a.value === 'number' ? a.value : Infinity) - (typeof b.value === 'number' ? b.value : Infinity))
  }
  return options
}

export class MissingFoundationToken extends Error {
  readonly token: string

  constructor(token: string) {
    super(`Unknown foundation token "${token}"`)
    this.token = token
  }
}

export function resolveToken<K extends string, V>(
  tokens: Readonly<Partial<Record<K, V>>>,
  key: K,
): V {
  const value = Object.hasOwn(tokens, key) ? tokens[key] : undefined
  if (value === undefined) throw new MissingFoundationToken(key)
  return value
}

export function resolveProperty(foundations: Foundations, property: PropertyValue): string | number {
  switch (property.kind) {
    case 'text':
      return property.value
    case 'colours':
      return resolveToken(foundations.colours, property.token)
    case 'spacing':
      return resolveToken(foundations.spacing, property.token)
    case 'radii':
      return resolveToken(foundations.radii, property.token)
    case 'sizes':
      return resolveToken(foundations.sizes ?? {}, property.token)
    case 'elevation':
      return resolveToken(foundations.elevation ?? {}, property.token)
    case 'typography':
      return describeTypography(resolveToken(foundations.typography ?? {}, property.token))
  }
}

// Older component templates stored these defaults as references to the app theme.
// Use their stored fallback in design-system rendering and exports.
export function designStyleValue<T extends string | number | undefined>(value: T): T | string {
  if (value === 'var(--polaris-color-bg-surface, #fff)') return '#fff'
  if (value === 'var(--polaris-color-text-primary, #14213a)') return '#14213a'
  return value
}
