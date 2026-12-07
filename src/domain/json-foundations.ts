import { canonicalFoundationToken, categories, foundationNameIndex, foundationTokenNamespace, importedFoundationToken, type Category } from './catalogue.ts'
import type { ColourToken, Foundations, FoundationValue, TypographyToken } from './foundations.ts'
import { comparableColour, primitiveReferenceLookup } from './colour-import-mapping.ts'
import { canonicalColourToken, primitiveShadeParts } from './colours.ts'

export type JsonTokenFinding = { token: string; reason: string }
export type ImportedToken = { value: FoundationValue; reference?: ColourToken | undefined }
export type ImportedDuplicates = Partial<Record<Category, Record<string, ImportedToken[]>>>

export function comparableFoundationValue(kind: Category, value: FoundationValue) {
  if (typeof value === 'number') return value
  if (typeof value === 'object') return JSON.stringify(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)))
  return kind === 'colours' ? comparableColour(value) : value
}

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

function interpret(name: string, type: string, value: unknown, inheritedKind?: Category): [Category, string, FoundationValue] | undefined {
  const namespace = foundationTokenNamespace(name)
  const named = namespace.kind ?? inheritedKind
  const segments = name.split(/[./]/).map(normalizeType)
  const words = name.toLowerCase().split(/[^a-z0-9]+/)
  const hints = [...segments, ...words]
  const textHints = [...hints, ...segments.slice(1).map((segment, index) => segments[index] + segment)]
  const textField = textTypes.get(type) ?? (['', 'string', 'float', 'number', 'dimension'].includes(type)
    ? textHints.map(hint => textTypes.get(hint)).find(Boolean) : undefined)
  if (named === 'typography' || !named && (type === 'typography' || textField || !type && isRecord(value) && Object.hasOwn(value, 'fontFamily'))) {
    const text = typographyValue(textField ? { [textField]: value } : isRecord(value) ? value : {})
    if (text) return ['typography', importedFoundationToken('typography', name), text]
    return
  }
  if (named === 'colours' || !named && (['color', 'colour', 'rgb', 'rgba'].includes(type) || !type && colourValue(value) !== undefined ||
    ['', 'string'].includes(type) && hints.some(hint => /^(?:colors?|colours?|palette)$/.test(hint)))) {
    const colour = colourValue(value)
    if (colour) return ['colours', canonicalColourToken(name), colour]
    return
  }
  if (named === 'elevation' || !named && (['shadow', 'boxshadow', 'dropshadow', 'elevation'].includes(type) ||
    ['', 'string'].includes(type) && hints.some(hint => /^(?:shadows?|boxshadow|elevation)$/.test(hint)))) {
    const shadow = shadowValue(value)
    if (shadow) return ['elevation', importedFoundationToken('elevation', name), shadow]
    return
  }
  if (named === 'icons' || !named && (['icon', 'svg'].includes(type) || ['', 'string'].includes(type) && hints.some(hint => /^(?:icons?|svg)$/.test(hint)))) {
    const svg = svgValue(value)
    if (svg) return ['icons', importedFoundationToken('icons', name), svg]
    return
  }
  const specific = dimensionTypes.get(type)
  const generic = ['dimension', 'number', 'float'].includes(type)
  if (named || specific || generic || !type) {
    const category = named ?? specific ?? hints.map(hint => dimensionTypes.get(hint)).find(Boolean)
      ?? (type === 'dimension' ? 'spacing' : undefined)
    const size = pixels(value)
    if (category && size !== undefined && size >= 0) {
      return [category, importedFoundationToken(category, name), size]
    }
  }
}

type SourceToken = { type: unknown; value: unknown; figmaAlias?: string }
type SourceEntry = { name: string; token: SourceToken; kind: Category | undefined }

function figmaAlias(extensions: unknown) {
  const alias = isRecord(extensions) ? extensions['com.figma.aliasData'] : undefined
  const name = isRecord(alias) ? alias.targetVariableName : undefined
  return typeof name === 'string' ? name.trim() : undefined
}

export function parseJsonFoundations(json: unknown, primitives?: ReadonlyMap<ColourToken, string>, existing?: Foundations) {
  if (!isRecord(json)) throw new Error('Choose a JSON file containing design tokens.')
  const tokens: [string, SourceToken][] = []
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
      tokens.push([name, { type, value: Object.hasOwn(node, '$value') ? node.$value : node.value, ...(alias && { figmaAlias: alias }) }])
      continue
    }
    const rawFontFamily = typeof node.fontFamily === 'string' || Array.isArray(node.fontFamily)
    const rawSvg = typeof node.svg === 'string'
    if (name && (!type || ['typography', 'color', 'colour', 'shadow', 'elevation', 'icon', 'svg'].includes(normalizeType(type)))
      && (rawFontFamily || rawSvg
        || Object.hasOwn(node, 'offsetX') || colourValue(node) !== undefined)) {
      const inferred = rawFontFamily ? 'typography'
        : rawSvg ? 'svg' : Object.hasOwn(node, 'offsetX') ? 'shadow' : 'color'
      tokens.push([name, { type: type ?? inferred, value: node }])
      continue
    }
    for (const [key, child] of Object.entries(node).reverse()) {
      if (key.startsWith('$') && key !== '$root' || ['__proto__', 'prototype', 'constructor'].includes(key)) continue
      const childPath = key === '$root' ? path : [...path, key]
      if (isRecord(child) && !('unit' in child && 'value' in child)) pending.push({ node: child, path: childPath, inheritedType: type })
      else tokens.push([childPath.join('.'), { type, value: child }])
    }
  }
  if (!tokens.length) throw new Error('The file contains no design tokens.')

  const foundations = emptyFoundationGroups()
  const unsupported: JsonTokenFinding[] = []
  const colourReferences: Partial<Record<ColourToken, ColourToken>> = {}
  const duplicates: ImportedDuplicates = {}
  const lookupPrimitive = primitiveReferenceLookup(primitives ?? new Map())
  const existingNames = new Map(categories.filter(kind => kind !== 'colours').map(kind =>
    [kind, foundationNameIndex(kind, existing?.[kind])] as const))
  const sourcePaths = new Map<string, SourceEntry[]>()
  const canonicalPaths = new Map<string, SourceEntry[]>()
  const canonicalKey = (kind: Category, name: string) => kind + ':' + canonicalFoundationToken(kind, name)
  const addSource = (index: Map<string, SourceEntry[]>, id: string, source: SourceEntry) => {
    const matches = index.get(id)
    if (matches) matches.push(source)
    else index.set(id, [source])
  }
  for (const [name, token] of tokens) {
    const kind = foundationTokenNamespace(name).kind ?? interpret(name, normalizeType(token.type), token.value)?.[0]
    const source = { name, token, kind }
    addSource(sourcePaths, name.replaceAll('/', '.'), source)
    if (kind) addSource(canonicalPaths, canonicalKey(kind, name), source)
  }
  function referenceSources(reference: string) {
    const exact = sourcePaths.get(reference.replaceAll('/', '.'))
    const kind = foundationTokenNamespace(reference).kind ?? exact?.[0]?.kind
    const groups = kind ? [canonicalPaths.get(canonicalKey(kind, reference))]
      : categories.map(category => canonicalPaths.get(canonicalKey(category, reference))).filter(Boolean)
    const equivalent = groups.length === 1 ? groups[0] : undefined
    return equivalent && (!exact || exact.every(token => equivalent.includes(token))) ? equivalent : exact
  }
  function workspaceSource(reference: string) {
    const named = foundationTokenNamespace(reference).kind
    const found = [...existingNames].flatMap(([kind, names]) => {
      if (named && named !== kind) return []
      const values: Readonly<Partial<Record<string, FoundationValue>>> | undefined = existing?.[kind]
      return (names.get(canonicalFoundationToken(kind, reference)) ?? []).map(id => ({ kind, value: values?.[id] }))
    })
    return found.length === 1 ? found[0] : undefined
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
      current = reference ? referenceSources(reference)?.[0]?.token : undefined
    }
    return ''
  }
  function resolve(value: unknown, trail: ReadonlySet<SourceToken>, onReference?: (id: ColourToken) => void): unknown {
    const reference = referenceTo(value)
    if (reference) {
      const sources = referenceSources(reference)
      const id = canonicalColourToken(reference)
      const kind = sources?.[0]?.kind ?? foundationTokenNamespace(reference).kind
      const primitive = !kind || kind === 'colours' ? lookupPrimitive(id) : undefined
      onReference?.(primitive ?? id)
      if (!sources && primitive) return primitives?.get(primitive)
      if (!sources) {
        const external = workspaceSource(reference)
        if (external?.value !== undefined) return external.value
      }
      const issue = `Cannot resolve the reference {${reference}} in this file.`
      const candidates = sources?.filter(source => !trail.has(source.token)) ?? []
      const first = candidates.find(source => !referenceTo(source.token.value)) ?? candidates[0]
      if (!first) throw new Error(issue)
      const resolved = resolve(first.token.value, new Set([...trail, first.token]), onReference)
      if (candidates.length > 1) {
        const compare = (source: SourceEntry, raw: unknown) => {
          const entry = interpret(source.name, sourceType(source.token), raw)
          return entry ? comparableFoundationValue(entry[0], entry[2]) : JSON.stringify(raw)
        }
        const expected = compare(first, resolved)
        for (const source of candidates) {
          if (source === first) continue
          if (source.kind !== first.kind ||
            compare(source, resolve(source.token.value, new Set([...trail, source.token]))) !== expected) throw new Error(issue)
        }
      }
      return resolved
    }
    if (Array.isArray(value)) return value.map(item => resolve(item, trail))
    if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, resolve(child, trail)]))
    return value
  }
  for (const [name, token] of tokens) {
    const type = sourceType(token)
    try {
      let reference: ColourToken | undefined
      const value = resolve(token.value, new Set([token]), id => { reference = id })
      const alias = referenceTo(token.value)
      const inheritedKind = alias && !token.type ? referenceSources(alias)?.[0]?.kind ?? workspaceSource(alias)?.kind : undefined
      const entry = interpret(name, type, value, inheritedKind)
      if (entry) {
        const [category, canonicalId, value] = entry
        // Keep existing primitive IDs when an older import stored the namespace twice.
        const id = category === 'colours' && primitiveShadeParts(canonicalId)
          ? lookupPrimitive(canonicalId as ColourToken) ?? canonicalId : canonicalId
        const target = category === 'colours' ? token.figmaAlias ? canonicalColourToken(token.figmaAlias) : reference : undefined
        if (Object.hasOwn(foundations[category], id)) {
          const group = duplicates[category] ??= {}
          const matching = group[id] ??= []
          matching.push({ value, reference: target })
          continue
        }
        if (target) colourReferences[id as ColourToken] = target
        Object.defineProperty(foundations[category], id, { value, enumerable: true, writable: true, configurable: true })
      } else unsupported.push({ token: name, reason: `Polaris could not map the ${type || 'untyped'} value to a foundation category.` })
    } catch (error) {
      unsupported.push({ token: name, reason: error instanceof Error ? error.message : 'Could not read this value.' })
    }
  }
  return { foundations, skipped: unsupported.length, unsupported, colourReferences, duplicates }
}
