import { foundationTokenNamespace, foundationTokenPrefixes, type Category } from './catalogue.ts'
import type { ColourToken, Foundations, FoundationValue, TypographyToken } from './foundations.ts'
import { primitiveReferenceLookup } from './colour-import-mapping.ts'
import { primitiveShadeParts } from './colours.ts'

export type JsonTokenFinding = { token: string; reason: string }

export function emptyFoundationGroups(): Required<Foundations> {
  return { colours: {}, typography: {}, spacing: {}, sizes: {}, radii: {}, elevation: {}, breakpoints: {}, icons: {} }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function colourValue(value: unknown) {
  const hex = isRecord(value) ? value.hex : value
  if (typeof hex === 'string' && /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(hex)) {
    const alpha = isRecord(value) ? value.alpha : undefined
    if (alpha === undefined || hex.length === 5 || hex.length === 9) return hex
    if (!finite(alpha) || alpha < 0 || alpha > 1) return
    if (alpha === 1) return hex
    const rgb = hex.length === 4 ? [...hex.slice(1)].map(digit => digit.repeat(2)).join('') : hex.slice(1)
    return '#' + rgb + Math.round(alpha * 255).toString(16).padStart(2, '0')
  }
  const rgb = typeof value === 'string' && /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(value)
  const components: unknown = rgb ? rgb.slice(1, 4).map(part => Number(part) / 255)
    : isRecord(value) && value.colorSpace === 'srgb' ? value.components
    : isRecord(value) && Object.hasOwn(value, 'r') ? [value.r, value.g, value.b] : undefined
  const alpha = rgb && rgb[4] !== undefined ? Number(rgb[4]) : isRecord(value) ? value.alpha ?? value.a ?? 1 : 1
  if (!Array.isArray(components) || components.length !== 3
    || !components.every(part => finite(part) && part >= 0 && part <= 1) || !finite(alpha) || alpha < 0 || alpha > 1) return
  return '#' + [...components, ...(alpha === 1 ? [] : [alpha])]
    .map(part => Math.round(part * 255).toString(16).padStart(2, '0')).join('')
}

const pixelsPerUnit: Record<string, number> = { px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6 }

function pixels(value: unknown) {
  if (finite(value)) return value
  const text = typeof value === 'string' ? /^(-?(?:\d+(?:\.\d+)?|\.\d+))\s*([a-z]+)?$/i.exec(value.trim()) : null
  const amount = text ? Number(text[1]) : isRecord(value) ? value.value : undefined
  const rawUnit = text ? text[2] ?? 'px' : isRecord(value) ? value.unit : undefined
  const unit = typeof rawUnit === 'string' ? rawUnit.toLowerCase() : ''
  const multiplier = Object.hasOwn(pixelsPerUnit, unit) ? pixelsPerUnit[unit] : undefined
  if (finite(amount) && multiplier !== undefined && finite(amount * multiplier)) return amount * multiplier
}

const weightNames: Record<string, number> = {
  thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, normal: 400, regular: 400, book: 400,
  medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900,
  extrablack: 950, ultrablack: 950,
}
function normalizeType(type: unknown) {
  return typeof type === 'string' ? type.toLowerCase().replace(/[\s_-]/g, '') : ''
}

const textFields = {
  fontFamily: 'fontFamily', fontFamilies: 'fontFamily', fontSize: 'fontSize', fontSizes: 'fontSize',
  fontWeight: 'fontWeight', fontWeights: 'fontWeight', lineHeight: 'lineHeight', lineHeights: 'lineHeight',
  letterSpacing: 'letterSpacing', fontStyle: 'fontStyle',
} as const
const textTypes = new Map(Object.entries(textFields).map(([type, field]) => [normalizeType(type), field] as const))

function typographyValue(raw: Record<string, unknown>): TypographyToken | undefined {
  const next: TypographyToken = {}
  for (const [key, value] of Object.entries(raw)) {
    const field = textTypes.get(normalizeType(key))
    if (field === 'fontFamily') {
      if (typeof value === 'string' && value.trim()) next.fontFamily = value.trim()
      else if (Array.isArray(value) && value.length && value.every(name => typeof name === 'string' && name.trim())) {
        next.fontFamily = value.map(name => /\s/.test(name.trim()) ? JSON.stringify(name.trim()) : name.trim()).join(', ')
      } else return
    } else if (field === 'fontWeight') {
      const name = normalizeType(value)
      const weight = Object.hasOwn(weightNames, name) ? weightNames[name] : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
      if (!finite(weight) || weight < 1 || weight > 1000) return
      next.fontWeight = weight
    } else if (field === 'fontStyle') {
      if (value !== 'normal' && value !== 'italic' && value !== 'oblique') return
      next.fontStyle = value
    } else if (field === 'lineHeight') {
      const percentage = typeof value === 'string' && /^(\d+(?:\.\d+)?)%$/.exec(value.trim())
      const number = percentage ? Number(percentage[1]) / 100 : pixels(value)
      if (number === undefined || number < 0) return
      next.lineHeight = number
      if (isRecord(value) || typeof value === 'string' && /[a-z]$/i.test(value.trim())) next.lineHeightUnit = 'px'
    } else if (field) {
      const number = pixels(value)
      if (number === undefined || field === 'fontSize' && number < 0) return
      next[field] = number
    }
  }
  if (Object.keys(next).length) return next
}

function shadowValue(value: unknown) {
  if (typeof value === 'string') {
    const css = value.trim()
    if (css === 'none' || /^[\w\s.,%#()+-]+$/.test(css) &&
      (typeof CSS === 'undefined' ? /^\s*(?:inset\s+)?-?(?:\d|\.)/i.test(css) : CSS.supports('box-shadow', css))) return css
    return
  }
  const layers = Array.isArray(value) ? value : [value]
  const shadows: string[] = []
  for (const layer of layers) {
    if (!isRecord(layer)) return
    const x = pixels(layer.offsetX ?? layer.x)
    const y = pixels(layer.offsetY ?? layer.y)
    const blur = pixels(layer.blur ?? layer.radius ?? 0)
    const spread = pixels(layer.spread ?? 0)
    const colour = colourValue(layer.color ?? layer.colour)
    if (x === undefined || y === undefined || blur === undefined || blur < 0 || spread === undefined || !colour) return
    shadows.push(`${layer.inset === true || layer.type === 'innerShadow' ? 'inset ' : ''}${x}px ${y}px ${blur}px ${spread}px ${colour}`)
  }
  return shadows.length ? shadows.join(', ') : undefined
}

function svgValue(value: unknown) {
  const raw = isRecord(value) ? value.svg : value
  if (typeof raw !== 'string') return
  const svg = raw.trim()
  const root = /^<svg(?=[\s/>])[^>]*>/.exec(svg)
  if (!root || !/(?:<\/svg>|\/>)$/.test(svg)) return
  const source = /\sxmlns\s*=/.test(root[0]) ? svg : svg.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"')
  if (typeof DOMParser !== 'undefined') {
    const svgDocument = new DOMParser().parseFromString(source, 'image/svg+xml')
    if (svgDocument.documentElement.namespaceURI !== 'http://www.w3.org/2000/svg' || svgDocument.querySelector('parsererror')) return
  }
  return source
}

type DimensionCategory = 'spacing' | 'sizes' | 'radii' | 'breakpoints'
const dimensionTypes = new Map<string, DimensionCategory>([
  ['spacing', 'spacing'], ['space', 'spacing'], ['spaces', 'spacing'], ['gap', 'spacing'], ['padding', 'spacing'], ['margin', 'spacing'],
  ['size', 'sizes'], ['sizes', 'sizes'], ['sizing', 'sizes'], ['width', 'sizes'], ['height', 'sizes'],
  ['radius', 'radii'], ['radii', 'radii'], ['borderradius', 'radii'], ['cornerradius', 'radii'],
  ['breakpoint', 'breakpoints'], ['breakpoints', 'breakpoints'], ['viewport', 'breakpoints'], ['screens', 'breakpoints'],
])

function interpret(name: string, type: string, value: unknown): [Category, string, FoundationValue] | undefined {
  const namespace = foundationTokenNamespace(name)
  const named = namespace.kind
  const qualified = (kind: Category) => foundationTokenPrefixes[kind] + '.' +
    (named === kind ? namespace.segments.join('.') : name.replaceAll('/', '.'))
  const segments = name.split(/[./]/).map(normalizeType)
  const words = name.toLowerCase().split(/[^a-z0-9]+/)
  const hints = [...segments, ...words]
  const textHints = [...hints, ...segments.slice(1).map((segment, index) => segments[index] + segment)]
  const textField = textTypes.get(type) ?? (['', 'string', 'float', 'number', 'dimension'].includes(type)
    ? textHints.map(hint => textTypes.get(hint)).find(Boolean) : undefined)
  if (named === 'typography' || !named && (type === 'typography' || textField || !type && isRecord(value) && Object.hasOwn(value, 'fontFamily'))) {
    const text = typographyValue(textField ? { [textField]: value } : isRecord(value) ? value : {})
    if (text) return ['typography', named ? qualified('typography') : name, text]
    return
  }
  if (named === 'colours' || !named && (['color', 'colour', 'rgb', 'rgba'].includes(type) || !type && colourValue(value) !== undefined ||
    ['', 'string'].includes(type) && hints.some(hint => /^(?:colors?|colours?|palette)$/.test(hint)))) {
    const colour = colourValue(value)
    if (colour) return ['colours', qualified('colours'), colour]
    return
  }
  if (named === 'elevation' || !named && (['shadow', 'boxshadow', 'dropshadow', 'elevation'].includes(type) ||
    ['', 'string'].includes(type) && hints.some(hint => /^(?:shadows?|boxshadow|elevation)$/.test(hint)))) {
    const shadow = shadowValue(value)
    if (shadow) return ['elevation', named ? qualified('elevation') : name, shadow]
    return
  }
  if (named === 'icons' || !named && (['icon', 'svg'].includes(type) || ['', 'string'].includes(type) && hints.some(hint => /^(?:icons?|svg)$/.test(hint)))) {
    const svg = svgValue(value)
    if (svg) return ['icons', named ? qualified('icons') : name, svg]
    return
  }
  const specific = dimensionTypes.get(type)
  const generic = ['dimension', 'number', 'float'].includes(type)
  if (named || specific || generic || !type) {
    const category = named ?? specific ?? hints.map(hint => dimensionTypes.get(hint)).find(Boolean)
      ?? (type === 'dimension' ? 'spacing' : undefined)
    const size = pixels(value)
    if (category && size !== undefined && size >= 0) {
      return [category, qualified(category), size]
    }
  }
}

type SourceToken = { type: unknown; value: unknown; figmaAlias?: string }

function figmaAlias(extensions: unknown) {
  const alias = isRecord(extensions) ? extensions['com.figma.aliasData'] : undefined
  const name = isRecord(alias) ? alias.targetVariableName : undefined
  return typeof name === 'string' ? name.trim() : undefined
}

export function parseJsonFoundations(json: unknown, primitives?: ReadonlyMap<ColourToken, string>) {
  if (!isRecord(json)) throw new Error('Choose a JSON file containing design tokens.')
  const tokens = new Map<string, SourceToken>()
  const pending: { node: Record<string, unknown>; path: string[]; inheritedType: unknown }[] = [
    { node: json, path: [], inheritedType: undefined },
  ]
  while (pending.length) {
    const { node, path, inheritedType } = pending.pop()!
    const type = node.$type ?? node.type ?? inheritedType
    const name = path.join('.')
    const legacyValue = Object.hasOwn(node, 'value') &&
      !(isRecord(node.value) && (Object.hasOwn(node.value, '$value') || Object.hasOwn(node.value, 'value')))
    if (name && (Object.hasOwn(node, '$value') || legacyValue)) {
      const alias = figmaAlias(node.$extensions)
      tokens.set(name, { type, value: Object.hasOwn(node, '$value') ? node.$value : node.value, ...(alias && { figmaAlias: alias }) })
      continue
    }
    const rawFontFamily = typeof node.fontFamily === 'string' || Array.isArray(node.fontFamily)
    const rawSvg = typeof node.svg === 'string'
    if (name && (!type || ['typography', 'color', 'colour', 'shadow', 'elevation', 'icon', 'svg'].includes(normalizeType(type)))
      && (rawFontFamily || rawSvg
        || Object.hasOwn(node, 'offsetX') || colourValue(node) !== undefined)) {
      const inferred = rawFontFamily ? 'typography'
        : rawSvg ? 'svg' : Object.hasOwn(node, 'offsetX') ? 'shadow' : 'color'
      tokens.set(name, { type: type ?? inferred, value: node })
      continue
    }
    for (const [key, child] of Object.entries(node).reverse()) {
      if (key.startsWith('$') && key !== '$root' || ['__proto__', 'prototype', 'constructor'].includes(key)) continue
      const childPath = key === '$root' ? path : [...path, key]
      if (isRecord(child) && !('unit' in child && 'value' in child)) pending.push({ node: child, path: childPath, inheritedType: type })
      else tokens.set(childPath.join('.'), { type, value: child })
    }
  }
  if (!tokens.size) throw new Error('The file contains no design tokens.')

  const foundations = emptyFoundationGroups()
  const unsupported: JsonTokenFinding[] = []
  const colourReferences: Partial<Record<ColourToken, ColourToken>> = {}
  const colourId = (name: string): ColourToken => name.startsWith('colour.') ? name as ColourToken : `colour.${name}`
  const lookupPrimitive = primitiveReferenceLookup(primitives ?? new Map())
  const sourcePaths = new Map<string, string | undefined>()
  for (const name of tokens.keys()) {
    const path = name.replaceAll('/', '.')
    sourcePaths.set(path, sourcePaths.has(path) ? undefined : name)
  }
  function sourceKey(reference: string) {
    return tokens.has(reference) ? reference : sourcePaths.get(reference.replaceAll('/', '.'))
  }
  function referenceTo(value: unknown) {
    return typeof value === 'string' ? /^\{([^{}]+)\}$/.exec(value.trim())?.[1]?.trim() : undefined
  }
  function sourceType(token: SourceToken) {
    const visited = new Set<SourceToken>()
    let current: SourceToken | undefined = token
    while (current && !visited.has(current)) {
      if (current.type) return normalizeType(current.type)
      visited.add(current)
      const reference = referenceTo(current.value)
      const key = reference && sourceKey(reference)
      current = key ? tokens.get(key) : undefined
    }
    return ''
  }
  function resolve(value: unknown, trail: ReadonlySet<string>, onReference?: (id: ColourToken) => void): unknown {
    const reference = referenceTo(value)
    if (reference) {
      const key = sourceKey(reference)
      const token = key === undefined ? undefined : tokens.get(key)
      const id = colourId(reference)
      const primitive = lookupPrimitive(id)
      onReference?.(primitive ?? id)
      if (!token && primitive) return primitives?.get(primitive)
      if (key === undefined || !token || trail.has(key)) throw new Error(`Cannot resolve the reference {${reference}} in this file.`)
      return resolve(token.value, new Set([...trail, key]), onReference)
    }
    if (Array.isArray(value)) return value.map(item => resolve(item, trail))
    if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, resolve(child, trail)]))
    return value
  }
  for (const [name, token] of tokens) {
    const type = sourceType(token)
    try {
      let reference: ColourToken | undefined
      const value = resolve(token.value, new Set([name]), id => { reference = id })
      const entry = interpret(name, type, value)
      if (entry) {
        const [category, canonicalId, value] = entry
        // Keep existing primitive IDs when an older import stored the namespace twice.
        const id = category === 'colours' && primitiveShadeParts(canonicalId)
          ? lookupPrimitive(canonicalId as ColourToken) ?? canonicalId : canonicalId
        Object.defineProperty(foundations[category], id, { value, enumerable: true, writable: true, configurable: true })
        const target = token.figmaAlias ? colourId(token.figmaAlias) : reference
        if (category === 'colours' && target) colourReferences[id as ColourToken] = target
      } else unsupported.push({ token: name, reason: `Polaris could not map the ${type || 'untyped'} value to a foundation category.` })
    } catch (error) {
      unsupported.push({ token: name, reason: error instanceof Error ? error.message : 'Could not read this value.' })
    }
  }
  return { foundations, skipped: unsupported.length, unsupported, colourReferences }
}
