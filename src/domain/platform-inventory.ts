import { primitiveShadeParts } from './colours.ts'
import { comparableColour } from './colour-import-mapping.ts'
import type { JsonTokenFinding } from './json-foundations.ts'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function declarations(value: unknown) {
  return Array.isArray(value) ? value.flatMap(item => {
    const { value, selector } = record(item)
    return typeof value === 'string' && Array.isArray(selector) && selector.every(item => typeof item === 'string')
      ? [{ value, selector: selector as string[] }] : []
  }) : []
}

export function platformInventoryTokens(input: unknown) {
  const inventory = record(input)
  const foundations = record(inventory.foundations)
  const paletteInventory = record(inventory.primitives)
  const semanticInventory = record(inventory.semanticTokens)
  const typography = record(foundations.typography)
  const legacy = inventory.schemaVersion === 1 && Object.hasOwn(foundations, 'typographyClasses') &&
    Object.hasOwn(foundations, 'tokens') && Object.hasOwn(inventory, 'semanticTokens') && Object.hasOwn(inventory, 'primitives')
  const grouped = inventory.schemaVersion === 2 && Object.hasOwn(typography, 'classes') &&
    Object.hasOwn(paletteInventory, 'colour') && Object.hasOwn(semanticInventory, 'colour')
  if (!legacy && !grouped) return

  const rootDeclarations = (tokens: Record<string, unknown>) => Object.fromEntries(Object.entries(tokens).map(([name, token]) => {
    const data = record(token)
    return [name, [{ value: data.value, selector: data.selector ?? [':root'] }]]
  }))
  const foundationTokens = grouped ? rootDeclarations({
    ...record(foundations.spacing), ...record(foundations.radius), ...record(foundations.layout),
    ...record(foundations.elevation), ...record(typography.tokens),
  }) : record(foundations.tokens)
  const scopedTokens = grouped ? rootDeclarations(record(semanticInventory.componentScoped)) : record(inventory.componentSpecificTokens)
  const sourcePrimitives = grouped ? rootDeclarations(record(paletteInventory.colour)) : paletteInventory

  const light: Record<string, unknown> = {}
  const dark: Record<string, unknown> = {}
  const primitives: Record<string, unknown> = {}
  const unsupported: JsonTokenFinding[] = []
  const notes: JsonTokenFinding[] = []
  const warn = (token: string, reason: string) => unsupported.push({ token, reason })
  const css = new Map<string, string>()
  const primitiveNames = new Map<string, string>()
  const plainRoot = /^:root(?:\s*,\s*\[data-theme\s*=\s*["']light["']\])?$/
  const themeSelector = (mode: 'light' | 'dark') => new RegExp(`^\\[data-theme\\s*=\\s*["']${mode}["']\\]$`)
  const rootValue = (value: unknown, mode: 'light' | 'dark') => {
    const definitions = declarations(value).filter(({ selector }) => selector.length === 1)
    const values = new Set(definitions.filter(({ selector: [scope] }) => scope &&
      (themeSelector(mode).test(scope.trim()) || mode === 'light' && plainRoot.test(scope.trim()))).map(({ value }) => value))
    return values.size === 1 ? values.values().next().value : undefined
  }
  const named = (name: string) => /^--[a-zA-Z\d]+(?:-[a-zA-Z\d]+)*$/.test(name) ? name.slice(2).toLowerCase() : undefined
  const hex = (value: unknown): value is string => typeof value === 'string' && /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)

  for (const [name, definitions] of Object.entries(sourcePrimitives)) {
    const shade = /^colour-(.+)-(\d+)$/.exec(named(name) ?? '')
    const value = rootValue(definitions, 'light')
    if (value) css.set(name, value)
    const token = shade && `colour.${shade[1]}.${Number(shade[2])}`
    if (token && primitiveShadeParts(token) && hex(value)) {
      primitives[token] = value
      primitiveNames.set(name, token)
    }
    else warn(name, 'This palette entry needs one fixed colour on a shade step supported by Polaris.')
  }
  const theme = record(inventory.theme)
  const generated: Record<string, string> = {}
  const paletteValues = grouped ? record(paletteInventory.generatedPalettes).values : theme.defaultGeneratedPalettes
  for (const [palette, shades] of Object.entries(record(paletteValues))) {
    if (!/^[a-z][a-z\d-]*$/.test(palette)) continue
    for (const [step, value] of Object.entries(record(shades))) {
      const token = `colour.theme-${palette}.${step}`
      if (primitiveShadeParts(token) && hex(value)) generated[token] = value
    }
  }
  Object.assign(light, primitives, generated)
  const defaults = record(theme.defaultResolvedSemantic)
  const lightDefaults = record(defaults.light)
  const darkDefaults = record(defaults.dark)
  const semantic = grouped ? Object.fromEntries(Object.entries(record(semanticInventory.colour)).map(([name, token]) => {
    const data = record(token)
    return [name, [
      { value: data.light, selector: [':root'] },
      { value: data.dark, selector: ['[data-theme="dark"]'] },
    ]]
  })) : semanticInventory
  const names = new Set([...Object.keys(semantic), ...Object.keys(lightDefaults), ...Object.keys(darkDefaults)])
  const cssReference = (value: string | undefined) => value?.trim().match(/^var\(\s*(--[\w-]+)\s*\)$/)?.[1]
  function modeValue(name: string, mode: 'light' | 'dark', visited: ReadonlySet<string> = new Set()): unknown {
    if (visited.has(name)) return
    const data = mode === 'light' ? lightDefaults : darkDefaults
    const resolved = Object.hasOwn(data, name) ? data[name] : undefined
    const inherited = mode === 'dark' ? rootValue(semantic[name], 'light') : undefined
    const raw = resolved ?? rootValue(semantic[name], mode) ?? inherited
    const parsed = typeof raw === 'string' ? raw.trim() : raw
    const reference = cssReference(typeof parsed === 'string' ? parsed : undefined)
    if (reference) {
      const primitive = primitiveNames.get(reference)
      if (primitive) return `{${primitive}}`
      if (names.has(reference)) return modeValue(reference, mode, new Set([...visited, name]))
      return css.get(reference)
    }
    if (!hex(parsed)) return parsed
    const ramp = Object.entries(resolved === undefined ? primitives : generated)
    const matching = ramp.filter(([, value]) => hex(value) && comparableColour(value) === comparableColour(parsed))
    // A CSS-scoped colour or a generated value can bind only when there is a unique exact shade in its source.
    return matching.length === 1 ? `{${matching[0]![0]}}` : parsed
  }
  for (const name of names) {
    const path = named(name)
    if (!path) continue
    const root = rootValue(semantic[name], 'light')
    if (root) css.set(name, root)
    const source = modeValue(name, 'light')
    const alternate = modeValue(name, 'dark')
    const separator = path.indexOf('-')
    const token = 'colour.' + (separator > 0 ? path.slice(0, separator) + '.' + path.slice(separator + 1) : path)
    if (source !== undefined) light[token] = source
    else warn(name, 'No unambiguous light or root colour was present.')
    if (alternate !== undefined) dark[token] = alternate
  }
  for (const [name, definitions] of Object.entries(foundationTokens)) {
    const value = rootValue(definitions, 'light')
    if (value) css.set(name, value)
  }
  function resolve(value: string | undefined, seen = new Set<string>()): string | undefined {
    const reference = cssReference(value)
    if (!reference) return value?.trim()
    if (seen.has(reference)) return
    return resolve(css.get(reference), new Set([...seen, reference]))
  }
  const contextual = new Set<string>()
  for (const [name, definitions] of Object.entries({ ...scopedTokens, ...foundationTokens })) {
    const path = named(name)
    if (!path || /^(?:font-family|type-mobile)-/.test(path)) continue
    const variants = declarations(definitions)
    const base = new Set(variants.filter(({ selector }) => selector.every(scope => !scope.startsWith('@'))).map(({ value }) => value))
    const value = resolve(css.get(name) ?? (base.size === 1 ? base.values().next().value : undefined))
    const kind = /(?:^|-)space(?:-|$)|-gap$|-gutter-/.test(path) ? 'spacing'
      : /^radius-/.test(path) ? 'radius' : /(?:width|height|target)$/.test(path) ? 'size'
      : /^(?:shadow|elevation)-/.test(path) ? 'elevation' : undefined
    if (!kind || !value) {
      warn(name, 'This declaration has no single fixed value in a supported foundation category.')
      continue
    }
    light[`${kind}.${path.replace(new RegExp(`^${kind === 'spacing' ? 'space' : kind}-`), '')}`] = value
    if (variants.some(item => resolve(item.value) !== value)) contextual.add(name)
  }
  for (const [selector, rules] of Object.entries(record(grouped ? typography.classes : foundations.typographyClasses))) {
    const match = /^\.([a-z\d]+)-([a-z\d-]+)$/i.exec(selector)
    if (!match || !Array.isArray(rules)) continue
    const base: Record<string, unknown> = {}
    for (const rule of rules) {
      const { context, declarations } = record(rule)
      if (!Array.isArray(context)) continue
      if (context.length) { contextual.add(selector); continue }
      for (const [field, value] of Object.entries(record(declarations))) {
        if (typeof value === 'string') base[field] = resolve(value) ?? value
      }
    }
    if (Object.keys(base).length) {
      light[`typography.${match[1]}.${match[2]}`] = {
        $type: 'typography', $value: {
          ...base,
          // CSS unitless line heights are numeric multipliers.
          ...(typeof base['line-height'] === 'string' && /^\d+(?:\.\d+)?$/.test(base['line-height'])
            ? { 'line-height': Number(base['line-height']) } : {}),
        },
      }
    } else warn(selector, 'No base typography declaration was present.')
  }
  if (contextual.size) notes.push({ token: 'Responsive and scoped rules',
    reason: `Imported base values where available. Contextual overrides for ${[...contextual].join(', ')} stay in the source CSS.` })
  const brand = record(foundations.brandAndIcons)
  const expectedAssets = Array.isArray(brand.assets) ? brand.assets.filter((path): path is string =>
    typeof path === 'string' && /\.svg$/i.test(path)) : []
  const components = Array.isArray(inventory.components) ? inventory.components.length : Object.values(record(inventory.components))
    .reduce<number>((count, group) => count + (Array.isArray(group) ? group.length : 0), 0)
  if (components) notes.push({ token: 'Components',
    reason: `${components} source references were listed without component definitions that Polaris can edit.` })
  if (Object.keys(record(inventory.patterns)).length || Object.keys(record(inventory.layouts)).length) notes.push({
    token: 'Patterns and layouts', reason: 'The inventory lists sections and routes. Their editable definitions are not included.' })
  const undefinedShadows = Object.keys(record(grouped ? record(inventory.provenance).referencesWithoutCssDefinition
    : inventory.tokenReferencesWithoutCssDefinition)).filter(name => /^--shadow-/.test(name))
  if (undefinedShadows.length) notes.push({ token: 'Elevation',
    reason: `${undefinedShadows.join(', ')} are referenced without shadow values. Include their values to import them.` })
  return { light, dark: { ...primitives, ...generated, ...dark }, darkNames: Object.keys(dark), unsupported, notes, expectedAssets }
}
