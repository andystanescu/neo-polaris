import { componentCellKey, componentParts } from './component-editor.ts'
import type { Foundations, PropertyValue } from './foundations.ts'
import type { ComponentVersion, Project } from './project.ts'

export type CssFinding = { selector: string; declaration: string; reason: string; property?: string; state?: string }
type Declaration = { property: string; value: string; source: string }
type CssRule = { selector: string; state: string; declarations: Declaration[] }
export type CssComponentImport = {
  id: string; name: string; source: string; button: boolean; rules: CssRule[]; variables: Record<string, string>; findings: CssFinding[]
  replaceId?: string
}

const cssProperties = new Set((
  'color background-color background-image background-size background-position background-repeat opacity padding padding-inline padding-block padding-top padding-right padding-bottom padding-left ' +
  'margin margin-inline margin-block border border-color border-style border-width border-radius outline outline-color outline-style ' +
  'outline-width outline-offset box-shadow font-family font-size font-weight font-style line-height letter-spacing text-align ' +
  'text-decoration text-transform white-space width height min-width min-height max-width max-height display flex-direction flex-wrap ' +
  'align-items align-self justify-content justify-items gap row-gap column-gap grid-template-columns grid-template-rows ' +
  'cursor box-sizing overflow text-overflow vertical-align aspect-ratio flex flex-grow flex-shrink flex-basis ' +
  'font transition transition-property transition-duration transition-timing-function transform transform-origin'
).split(' '))
const safeFunctions = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'oklch', 'oklab', 'lab', 'lch', 'color',
  'calc', 'min', 'max', 'clamp', 'repeat', 'minmax', 'fit-content', 'var', 'color-mix',
  'linear-gradient', 'radial-gradient', 'conic-gradient', 'cubic-bezier', 'steps',
  'translate', 'translatex', 'translatey', 'rotate', 'scale', 'scalex', 'scaley', 'skew', 'matrix'])
const states: Record<string, string> = { hover: 'Hover', focus: 'Focus', 'focus-visible': 'Focus visible',
  active: 'Pressed', disabled: 'Disabled' }

// Split at top-level separators while retaining comments, quotes and nested values as CSS syntax.
function cssParts(text: string, delimiter: string): string[] {
  const parts: string[] = []
  let start = 0, depth = 0, quote = ''
  for (let i = 0; i < text.length; i++) {
    const character = text[i]!
    if (character === '\\') { i++; continue }
    if (quote) {
      if (character === quote) quote = ''
      continue
    }
    if (character === '"' || character === "'") { quote = character; continue }
    if ((character === delimiter || delimiter === '}' && character === ';') && depth === 0) {
      parts.push(text.slice(start, i).trim())
      start = i + 1
    }
    if ('({['.includes(character)) depth++
    if (')}]'.includes(character)) {
      depth--
      if (delimiter === '}' && character === '}' && depth === 0) {
        parts.push(text.slice(start, i).trim())
        start = i + 1
      }
    }
  }
  const last = text.slice(start).trim()
  if (last) parts.push(last)
  return parts
}

export function readCssComponents(css: string, source: string, filename = source) {
  const components = new Map<string, CssComponentImport>()
  const module = filename.split('/').at(-1)?.match(/^([\w-]+)\.module\.css$/i)?.[1]
  const idFor = (className: string) => 'css-component-' + (module ? encodeURIComponent(module) + '.' : '') + className
  const findings: CssFinding[] = []
  const variables: Record<string, string> = {}
  const text = css.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g, part => part.startsWith('/*') ? ' ' : part)
  for (const block of cssParts(text, '}')) {
    const opening = block.indexOf('{')
    const selectors = opening < 0 ? '' : block.slice(0, opening).trim()
    if (opening < 0 || selectors.startsWith('@')) {
      findings.push({ selector: selectors || source, declaration: block + (opening < 0 ? '' : '}'),
        reason: 'At-rules and standalone CSS statements need manual review.' })
      continue
    }
    const declarations = cssParts(block.slice(opening + 1), ';').filter(Boolean).map(source => {
      const colon = source.indexOf(':')
      return { property: colon < 0 ? '' : source.slice(0, colon).trim(),
        value: colon < 0 ? '' : source.slice(colon + 1).trim(), source }
    })
    for (const selector of cssParts(selectors, ',')) {
      if (selector === ':root') {
        for (const item of declarations) {
          if (item.property.startsWith('--')) variables[item.property] = item.value
          else findings.push({ selector, declaration: item.source, reason: 'Global styles need manual review.' })
        }
        continue
      }
      const match = /^(?:([a-z][\w-]*))?\.([a-z_][\w-]*)(?::([a-z-]+))?$/i.exec(selector)
      const state = match?.[3] ? states[match[3].toLowerCase()] : 'Default'
      if (!match || !state || match[3] && !Object.hasOwn(states, match[3].toLowerCase())) {
        findings.push({ selector, declaration: declarations.map(item => item.source).join('; '),
          reason: 'This selector needs markup or an interaction that cannot be inferred from CSS.' })
        continue
      }
      const className = match[2]!
      const id = idFor(className)
      const button = match[1]?.toLowerCase() === 'button' || /(^|[-_])(button|btn)([-_]|$)/i.test(className)
      const label = (text: string) => text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/^./, letter => letter.toUpperCase())
      const name = module ? label(module) + ' · ' + label(className) : label(className)
      const component = components.get(id) ?? { id, name, source, button, rules: [], variables, findings: [] }
      component.button ||= button
      component.rules.push({ selector, state, declarations })
      components.set(id, component)
    }
  }
  for (const finding of findings) {
    const classes = (finding.selector.startsWith('@') ? finding.declaration : finding.selector).matchAll(/\.([a-z_][\w-]*)/gi)
    for (const name of new Set([...classes].map(match => match[1]!))) components.get(idFor(name))?.findings.push(finding)
  }
  return { components: [...components.values()], findings, variables }
}

const stylableKind = (property: string) => property === 'color' || property.endsWith('-color') ? 'colours'
  : property === 'border-radius' ? 'radii' : /^(padding|margin|gap|row-gap|column-gap)/.test(property) ? 'spacing'
    : /(?:width|height)$/.test(property) ? 'sizes' : property === 'box-shadow' ? 'elevation' : undefined
const variableName = (name: string) => name.toLowerCase().replace(/^--/, '').replace(/^color(?=[._/-])/, 'colour').replace(/[._/]+/g, '-')
const camelCase = (value: string) => value.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
const raw = (value: string): PropertyValue => ({ kind: 'text', value })

function cssValue(property: string, input: string, variables: Record<string, string>, foundations: Foundations): PropertyValue | undefined {
  function resolve(value: string, visited: ReadonlySet<string>): string | undefined {
    if (!value || /[\\<>;!{}\u0000-\u001f]/.test(value) ||
      [...value.matchAll(/([\w-]+)\s*\(/g)].some(match => !safeFunctions.has(match[1]!.toLowerCase()))) return
    let missing = false
    const resolved = value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]+))?\)/gi, (_whole, name: string, fallback?: string) => {
      const declared = Object.hasOwn(variables, name) ? variables[name] : undefined
      const replacement = !visited.has(name) && declared ? resolve(declared, new Set([...visited, name])) : undefined
      if (replacement === undefined && !fallback) missing = true
      return replacement ?? fallback?.trim() ?? ''
    })
    return !missing && !/\bvar\s*\(/i.test(resolved) && resolved.trim() ? resolved.trim() : undefined
  }
  const variable = /^var\(\s*(--[\w-]+)\s*(?:,.*)?\)$/i.exec(input)?.[1]
  const kind = stylableKind(property)
  if (kind && variable) {
    const name = variableName(variable)
    const short = (token: string) => variableName(token).replace(/^(?:colour|spacing|space|radius|size|elevation|shadow)-/, '')
    const entries = Object.keys(foundations[kind] ?? {})
    const exact = entries.filter(token => variableName(token) === name)
    const matches = exact.length ? exact : entries.filter(token => short(token) === short(name))
    if (matches.length === 1) return { kind, token: matches[0] } as PropertyValue
  }
  const value = resolve(input, new Set())
  return value === undefined || (typeof CSS !== 'undefined' && !CSS.supports(property, value)) ? undefined : raw(value)
}

function editableDeclarations(item: Declaration): Declaration[] {
  const property = item.property.toLowerCase()
  if (property === 'background') {
    if (/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(item.value)) return [{ ...item, property: 'background-image' }]
    if (/^(?:#[\da-f]+|[a-z-]+|(?:rgba?|hsla?|var|oklch|color-mix)\(.+\))$/i.test(item.value)) {
      return [{ ...item, property: 'background-color' }]
    }
  }
  if (property === 'border' || property === 'outline') {
    const parts = cssParts(item.value, ' ').filter(Boolean)
    const width = parts.find(part => /^(?:\d*\.?\d+(?:px|em|rem)|0|thin|medium|thick)$/i.test(part))
    const style = parts.find(part => /^(?:solid|dashed|dotted|double|none|hidden|inset|outset|ridge|groove)$/i.test(part))
    const colour = parts.find(part => part !== width && part !== style)
    if (parts.length === 3 && width && style && colour) return [
      { ...item, property: property + '-width', value: width },
      { ...item, property: property + '-style', value: style },
      { ...item, property: property + '-color', value: colour },
    ]
  }
  return [item]
}

export function cssComponentVersion(candidate: CssComponentImport, foundations: Foundations, savedAt?: string): ComponentVersion {
  const findings: CssFinding[] = [...candidate.findings]
  const styles: Record<string, string> = {}
  const byState = new Map<string, Record<string, PropertyValue>>([['Default', { label: raw(candidate.name) }]])
  for (const rule of candidate.rules) {
    const values = byState.get(rule.state) ?? {}
    byState.set(rule.state, values)
    const variables = { ...candidate.variables, ...Object.fromEntries(rule.declarations.filter(item =>
      item.property.startsWith('--')).map(item => [item.property, item.value])) }
    for (const { property, value, source } of rule.declarations.flatMap(editableDeclarations)) {
      if (property.startsWith('--')) continue
      const css = property.toLowerCase()
      const key = camelCase(css)
      const converted = cssProperties.has(css) ? cssValue(css, value, variables, foundations) : undefined
      if (cssProperties.has(css)) {
        styles[key] = key
        byState.get('Default')![key] ??= raw('')
        if (converted) values[key] = converted
        else values[key] ??= raw('')
      }
      if (!converted) findings.push({ selector: rule.selector, declaration: source, reason: cssProperties.has(css)
        ? 'No safe value could be resolved. Edit the matching property in the contract.'
        : 'This CSS property needs manual mapping.', ...(cssProperties.has(css) && { property: key, state: rule.state }) })
    }
  }
  const variant = 'Default', size = 'Default'
  const type = candidate.button ? 'Button' : 'Tag'
  const version: ComponentVersion = {
    kind: 'component', entityId: candidate.id, id: candidate.id + '-v1', number: '1.0',
    ...(savedAt && { savedAt }),
    contract: { purpose: candidate.button ? 'action' : 'display', intendedUse: '', behaviour: [], accessibility: [] },
    structure: { element: candidate.button ? 'button' : 'span', content: 'label', styles },
    properties: byState.get('Default')!,
    cssImport: { source: candidate.source, findings },
  }
  const parts = componentParts(type, version)
  const other = Object.values(styles).filter(key => !parts.some(part => part.properties.includes(key)))
  if (other.length) parts.push({ id: 'css-styles', label: 'CSS styles', properties: other })
  return { ...version, editor: { type, cssInteraction: !candidate.button, variants: [variant], sizes: [size], states: [...byState.keys()],
    cells: Object.fromEntries([...byState].filter(([state]) => state !== 'Default').map(([state, values]) =>
      [componentCellKey({ variant, size, state }), values])), parts } }
}

export const cssImportSelection = (id: string) => 'components:' + id

export function addCssComponents(project: Project, components: readonly CssComponentImport[], selected: ReadonlySet<string>, published: Foundations) {
  const entities = { ...project.entities }, versions = { ...project.versions }
  for (const candidate of components) {
    if (!selected.has(cssImportSelection(candidate.id))) continue
    const entityId = candidate.replaceId ?? candidate.id
    const existing = Object.hasOwn(entities, entityId) ? entities[entityId] : undefined
    if (existing && (!candidate.replaceId || existing.kind !== 'component')) continue
    const imported = cssComponentVersion(candidate, published, new Date().toISOString())
    const latest = existing && latestImportedComponentVersion(project, entityId)
    const [major = 1, minor = 0] = latest?.number.split('.').map(Number) ?? []
    const version = existing ? { ...imported, entityId, id: crypto.randomUUID(),
      number: latest ? `${major || 1}.${(minor || 0) + 1}` : '1.0' } : imported
    if (!existing) entities[entityId] = { id: entityId, name: candidate.name, kind: 'component' }
    versions[version.id] = version
  }
  return { ...project, entities, versions }
}

export function latestImportedComponentVersion(project: Project, entityId: string) {
  return Object.values(project.versions).filter((version): version is ComponentVersion =>
    version?.kind === 'component' && version.entityId === entityId)
    .sort((left, right) => right.number.localeCompare(left.number, 'en', { numeric: true }))[0]
}
