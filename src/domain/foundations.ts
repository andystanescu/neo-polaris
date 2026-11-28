export type ColourToken = `colour.${string}`
export type SpacingToken = `spacing.${string}`
export type RadiusToken = `radius.${string}`
export type BreakpointToken = `breakpoint.${string}`

type TokenFoundations = {
  readonly colours: Readonly<Partial<Record<ColourToken, string>>>
  readonly spacing: Readonly<Partial<Record<SpacingToken, number>>>
  readonly radii: Readonly<Partial<Record<RadiusToken, number>>>
  readonly breakpoints: Readonly<Partial<Record<BreakpointToken, number>>>
}

export type Foundations = TokenFoundations & {
  readonly elevation?: Readonly<Record<string, string>>
  readonly typography?: Readonly<Record<string, { fontFamily: string }>>
  readonly sizes?: Readonly<Record<string, number>>
  readonly icons?: Readonly<Record<string, string>>
}

export type FoundationKind = keyof TokenFoundations

export type PropertyValue =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'colours'; readonly token: ColourToken }
  | { readonly kind: 'spacing'; readonly token: SpacingToken }
  | { readonly kind: 'radii'; readonly token: RadiusToken }

export function listFoundationOptions(foundations: Foundations, kind: FoundationKind) {
  return Object.entries(foundations[kind]).map(([token, value]) => ({ token, value }))
}

export function resolveToken<K extends string, V>(
  tokens: Readonly<Partial<Record<K, V>>>,
  key: K,
): V {
  const value = Object.hasOwn(tokens, key) ? tokens[key] : undefined
  if (value === undefined) throw new Error(`Unknown foundation token "${key}"`)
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
  }
}
