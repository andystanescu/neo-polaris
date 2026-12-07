import type { ColourToken, FoundationValue, Foundations } from './foundations.ts'
import type { Entity, Project } from './project.ts'
import { canonicalColourToken, type SemanticBindings } from './colours.ts'
import { canonicalFoundationToken, categories, foundationNameIndex, foundationTokenNamespace, importedFoundationToken } from './catalogue.ts'
import { comparableFoundationValue } from './json-foundations.ts'
import { comparableColour, existingSemanticColourLookup, matchImportedColourBindings, primitiveColours, primitiveReferenceLookup, type ColourSource } from './colour-import-mapping.ts'

type RGB = { r: number; g: number; b: number; a?: number }
type Alias = { type: 'VARIABLE_ALIAS'; id: string }
type Variable = { name: string; variableCollectionId: string; resolvedType: string; scopes?: string[];
  valuesByMode: Record<string, RGB | Alias | number | boolean | string> }
type Node = {
  id: string; name: string; type: string; children?: Node[]; description?: string
  componentId?: string; componentPropertyDefinitions?: Record<string, { type: string; variantOptions?: string[]; defaultValue?: unknown }>
  styles?: Record<string, string>; fills?: { type: string; color?: RGB; opacity?: number; visible?: boolean }[]; strokes?: Node['fills']
  style?: { fontFamily?: string }
  effects?: { type: string; visible?: boolean; offset?: { x: number; y: number }; radius: number; spread?: number; color?: RGB }[]
  boundVariables?: Record<string, Alias | Alias[]>
}
type Style = { name: string; styleType: string }
type Tree = { document: Node; styles?: Record<string, Style> }
export type FigmaSnapshot = {
  source: { key: string; nodeId?: string }
  file: { name: string; document?: Node; styles?: Tree['styles']; nodes?: Record<string, Tree> }
  variables?: { variables: Record<string, Variable>; variableCollections: Record<string,
    { defaultModeId: string; modes: { modeId: string; name: string }[] }> }
  variableWarning?: string
}
export type FigmaFinding = { severity: 'Warning' | 'Error'; message: string }
export type FigmaReport = { name: string; url: string; tokens: number; components: number; patterns?: number; layouts?: number;
  retained?: number; findings: FigmaFinding[] }

function tokenName(name: string) {
  return name.trim().toLowerCase().replace(/\s*\/\s*/g, '.').replace(/[^a-z0-9._-]+/g, '-')
}

function rgbHex(colour: RGB) {
  const channels = [colour.r, colour.g, colour.b, ...(colour.a === undefined || colour.a === 1 ? [] : [colour.a])]
  return '#' + channels.map(value => Math.round(255 * Math.min(1, Math.max(0,value))).toString(16).padStart(2,'0')).join('')
}

export function prepareFigmaImport(project: Project, data: FigmaSnapshot, bindings: SemanticBindings = {}) {
  const { key, nodeId } = data.source
  const tree = nodeId ? data.file.nodes?.[nodeId] : data.file.document && { document: data.file.document, styles: data.file.styles }
  if (!tree?.document) throw new Error('This Figma source returned no design nodes.')
  const url = 'https://www.figma.com/design/' + key + (nodeId ? '?node-id=' + nodeId.replace(':', '-') : '')
  const report: FigmaReport = { name: data.file.name ?? 'Figma design', url, tokens: 0, components: 0, findings: [] }
  function reportFinding(message: string, severity: FigmaFinding['severity'] = 'Warning') {
    report.findings.push({ severity, message })
  }
  if (data.variableWarning) reportFinding(data.variableWarning)
  const foundations = {
    colours: { ...project.foundations.colours }, typography: { ...project.foundations.typography },
    spacing: { ...project.foundations.spacing }, radii: { ...project.foundations.radii },
    breakpoints: { ...project.foundations.breakpoints }, sizes: { ...project.foundations.sizes },
    elevation: { ...project.foundations.elevation }, icons: { ...project.foundations.icons },
  } satisfies Foundations
  type FoundationGroup = keyof typeof foundations
  const lookupPrimitive = primitiveReferenceLookup(primitiveColours(project.foundations.colours, bindings))
  const existingSemanticToken = existingSemanticColourLookup(project.foundations.colours)
  const colourSources: Partial<Record<ColourToken, { light?: ColourSource; dark?: ColourSource }>> = {}
  const existingNames = new Map(categories.map(kind => [kind, foundationNameIndex(kind, project.foundations[kind])] as const))
  const incomingNames = new Map<string, string>()
  const conflictingNames = new Set<string>()
  function addToken<V extends FoundationValue>(group: FoundationGroup, target: Partial<Record<string, V>>, rawName: string, value: V) {
    const canonical = canonicalFoundationToken(group, rawName)
    const identity = group + ':' + canonical
    if (conflictingNames.has(identity)) return
    const original = existingNames.get(group)?.get(canonical) ?? []
    if (group !== 'colours' && original.length > 1) {
      reportFinding(canonical + ' matches multiple tokens in this workspace. Kept the workspace tokens.', 'Error')
      conflictingNames.add(identity)
      return
    }
    const earlier = incomingNames.get(identity)
    const name = group === 'colours' ? rawName : original[0] ?? earlier ?? importedFoundationToken(group, rawName)
    if (Object.hasOwn(target, name)) {
      const previous = target[name]!
      if (comparableFoundationValue(group, previous) !== comparableFoundationValue(group, value)) {
        if (group !== 'colours' && earlier && !original.length) {
          delete target[earlier]
          report.tokens--
          conflictingNames.add(identity)
          reportFinding(canonical + ' has conflicting values in Figma. Review the source tokens before importing it.', 'Error')
        } else reportFinding(name + ' conflicts with an existing ' + group + ' token. Existing ' + JSON.stringify(previous) +
          ', Figma ' + JSON.stringify(value) + '. Kept the existing token.', 'Error')
      }
      return
    }
    target[name] = value
    incomingNames.set(identity, name)
    report.tokens++
  }
  const variables = data.variables?.variables ?? {}
  const collections = data.variables?.variableCollections ?? {}
  function resolveVariable(id: string, mode: string, visited = new Set<string>(), onAlias?: (name: string) => void): RGB | string | number | boolean | undefined {
    const variable = variables[id]
    if (!variable || visited.has(id)) return
    visited.add(id)
    const fallback = collections[variable.variableCollectionId]?.defaultModeId ?? ''
    const value = variable.valuesByMode[mode] ?? variable.valuesByMode[fallback]
    if (typeof value === 'object' && value && 'type' in value) {
      const referenced = variables[value.id]
      if (referenced) onAlias?.(referenced.name)
      const sameCollection = referenced?.variableCollectionId === variable.variableCollectionId
      const modeName = collections[variable.variableCollectionId]?.modes.find(entry => entry.modeId === mode)?.name
      const matchingMode = collections[referenced?.variableCollectionId ?? '']?.modes.find(entry =>
        entry.name.trim().toLowerCase() === modeName?.trim().toLowerCase())?.modeId
      return resolveVariable(value.id, sameCollection ? mode : matchingMode ?? '', visited, onAlias)
    }
    return value
  }
  function addSemanticColour(token: ColourToken, light: ColourSource | undefined, dark: ColourSource | undefined) {
    const source = light ?? dark
    if (!source) return
    const existing = foundations.colours[token]
    if (existing && light && comparableColour(existing) !== comparableColour(light.value)) {
      addToken('colours', foundations.colours, token, light.value)
      return
    }
    if (!existing) addToken('colours', foundations.colours, token, source.value)
    const modes = { ...colourSources[token] }
    for (const [mode, candidate] of [['light', light], ['dark', dark]] as const) {
      if (!candidate) continue
      const previous = modes[mode]
      if (!previous) modes[mode] = candidate
      else if (comparableColour(previous.value) !== comparableColour(candidate.value)) {
        reportFinding(token + ' has conflicting ' + mode + ' values in Figma. Kept ' + previous.value + '.', 'Error')
      } else if (previous.reference && candidate.reference && previous.reference !== candidate.reference) {
        modes[mode] = { value: previous.value, reference: undefined, ambiguous: true }
        reportFinding(token + ' has different primitive aliases for the same ' + mode + ' value.')
      } else if (!previous.ambiguous && !previous.reference && candidate.reference) modes[mode] = candidate
    }
    colourSources[token] = modes
  }
  for (const [id, variable] of Object.entries(variables)) {
    const collection = collections[variable.variableCollectionId]
    const modes = collection?.modes ?? Object.keys(variable.valuesByMode).map(modeId => ({ modeId, name: modeId }))
    const token = canonicalColourToken(tokenName(variable.name))
    const semanticToken = existingSemanticToken(token)
    const semantic = variable.resolvedType === 'COLOR' && !primitiveColours({ [token]: '#000' }, bindings).has(token)
    const handledModes = new Set<string>()
    if (semantic) {
      const defaultMode = collection?.defaultModeId ?? modes[0]?.modeId
      const lightMode = modes.find(mode => /^light$/i.test(mode.name.trim()))?.modeId
        ?? modes.find(mode => mode.modeId === defaultMode && !/^dark$/i.test(mode.name.trim()))?.modeId
      const darkMode = modes.find(mode => /^dark$/i.test(mode.name.trim()))?.modeId
      if (lightMode) handledModes.add(lightMode)
      if (darkMode) handledModes.add(darkMode)
      function readColour(mode: string | undefined): ColourSource | undefined {
        if (!mode) return
        let reference: ColourToken | undefined
        const value = resolveVariable(id, mode, new Set(), name => { reference = canonicalColourToken(tokenName(name)) })
        if (value && typeof value === 'object' && 'r' in value) return { value: rgbHex(value), reference }
        reportFinding(variable.name + ' (' + (modes.find(entry => entry.modeId === mode)?.name ?? mode) + ') needs mapping.', value === undefined ? 'Error' : 'Warning')
      }
      const light = readColour(lightMode)
      addSemanticColour(semanticToken, light, modes.length === 1 && !darkMode ? light : readColour(darkMode))
    }
    for (const mode of modes) {
      if (handledModes.has(mode.modeId)) continue
      const name = tokenName(variable.name) + (mode.modeId === (collection?.defaultModeId ?? modes[0]?.modeId) ? '' : '.mode.' + tokenName(mode.name))
      const value = resolveVariable(id, mode.modeId)
      const scopes = variable.scopes ?? []
      if (variable.resolvedType === 'COLOR' && typeof value === 'object' && 'r' in value) {
        const nameInPolaris = canonicalColourToken(name)
        const key = lookupPrimitive(nameInPolaris) ?? nameInPolaris
        const hex = rgbHex(value)
        const existing = foundations.colours[key]
        if (!existing || comparableColour(existing) !== comparableColour(hex)) addToken('colours', foundations.colours, key, hex)
      } else if (typeof value === 'number' && value >= 0 && Number.isFinite(value)) {
        const kind = foundationTokenNamespace(name).kind
        if (kind === 'radii' || !kind && (/radius|radii/.test(name) || scopes.includes('CORNER_RADIUS'))) addToken('radii', foundations.radii, name, value)
        else if (kind === 'breakpoints' || !kind && /breakpoint/.test(name)) addToken('breakpoints', foundations.breakpoints, name, value)
        else if (kind === 'spacing' || !kind && (/spacing|gap|padding/.test(name) || scopes.includes('GAP'))) addToken('spacing', foundations.spacing, name, value)
        else if (kind === 'sizes' || !kind && (/size|width|height/.test(name) || scopes.includes('WIDTH_HEIGHT'))) addToken('sizes', foundations.sizes, name, value)
        else reportFinding(variable.name + ' needs a numeric token category.')
      } else if (typeof value === 'string' && scopes.includes('FONT_FAMILY')) {
        addToken('typography', foundations.typography, name, { fontFamily: value })
      } else reportFinding(variable.name + ' (' + mode.name + ') needs mapping.', value === undefined ? 'Error' : 'Warning')
    }
  }
  const entities = { ...project.entities }
  const styleIDs = new Set<string>()
  const missingStyleIDs = new Set<string>()
  const missingVariables = new Set<string>()
  const pending = [{ node: tree.document, isVariant: false }]
  const componentIDs = new Set<string>()
  const instanceIDs = new Set<string>()
  while (pending.length) {
    const { node, isVariant } = pending.pop()!
    if (node.type === 'COMPONENT') componentIDs.add(node.id)
    if (node.type === 'INSTANCE' && node.componentId) instanceIDs.add(node.componentId)
    if (node.type === 'COMPONENT_SET' || (node.type === 'COMPONENT' && !isVariant)) {
      const id = 'figma-' + key + '-' + node.id.replace(':','-')
      const componentURL = 'https://www.figma.com/design/' + key + '?node-id=' + node.id.replace(':', '-')
      const entity: Entity = {
        id, kind: 'component', name: node.name,
        figmaDraft: {
          url: componentURL, description: node.description ?? '',
          variants: node.type === 'COMPONENT_SET' ? (node.children ?? []).filter(child => child.type === 'COMPONENT').map(child => child.name) : [],
          properties: Object.entries(node.componentPropertyDefinitions ?? {}).map(([name, prop]) => ({
            name, type: prop.type, options: prop.variantOptions ?? [], defaultValue: prop.defaultValue,
          })),
        },
      }
      if (!Object.hasOwn(entities,id)) {
        entities[id] = entity
        report.components++
        reportFinding(node.name + ' needs a Polaris component structure, behaviour and accessibility guidance.')
      } else if (JSON.stringify(entities[id]) !== JSON.stringify(entity)) reportFinding(node.name + ' has source changes. Kept the existing draft.', 'Error')
    }
    for (const aliases of Object.values(node.boundVariables ?? {})) {
      for (const binding of Array.isArray(aliases) ? aliases : [aliases]) {
        if (binding?.type === 'VARIABLE_ALIAS' && !variables[binding.id]) missingVariables.add(binding.id)
      }
    }
    for (const [field, id] of Object.entries(node.styles ?? {})) {
      if (styleIDs.has(id)) continue
      const style = tree.styles?.[id]
      if (!style) { missingStyleIDs.add(id); continue }
      const name = tokenName(style.name)
      const paints = field === 'stroke' ? node.strokes : node.fills
      const visible = paints?.filter(paint => paint.visible !== false)
      if (style.styleType === 'FILL' && visible?.length === 1 && visible[0]?.type === 'SOLID' && visible[0].color) {
        const colour = visible[0].color
        const canonical = canonicalColourToken(name)
        const token = lookupPrimitive(canonical) ?? existingSemanticToken(canonical)
        const value = rgbHex({ ...colour, a: (colour.a ?? 1) * (visible[0].opacity ?? 1) })
        if (primitiveColours({ [token]: value }, bindings).has(token) || colourSources[token]) {
          const existing = foundations.colours[token]
          if (!existing || comparableColour(existing) !== comparableColour(value)) addToken('colours', foundations.colours, token, value)
        }
        else {
          const source = { value, reference: undefined }
          addSemanticColour(token, source, source)
        }
      } else if (style.styleType === 'TEXT' && node.style?.fontFamily) {
        addToken('typography', foundations.typography, name, { fontFamily: node.style.fontFamily })
      } else if (style.styleType === 'EFFECT' && node.effects?.length && node.effects.every(effect =>
        effect.visible === false || (['DROP_SHADOW','INNER_SHADOW'].includes(effect.type) && effect.offset && effect.color))) {
        const effects = node.effects.filter(effect => effect.visible !== false).map(effect =>
          `${effect.type === 'INNER_SHADOW' ? 'inset ' : ''}${effect.offset!.x}px ${effect.offset!.y}px ${effect.radius}px ${effect.spread ?? 0}px ${rgbHex(effect.color!)}`)
        if (effects.length) addToken('elevation', foundations.elevation, name, effects.join(', '))
      } else {
        reportFinding(style.name + ' uses a style Polaris could not map.')
      }
      styleIDs.add(id)
    }
    for (const child of node.children ?? []) pending.push({ node: child, isVariant: node.type === 'COMPONENT_SET' })
  }
  const externalInstances = [...instanceIDs].filter(id => !componentIDs.has(id) && !project.entities['figma-' + key + '-' + id.replace(':', '-')])
  if (externalInstances.length) reportFinding(externalInstances.length + ' component references point outside the imported selection.', 'Error')
  if (missingStyleIDs.size) reportFinding(missingStyleIDs.size + ' style references were not included in the Figma response.', 'Error')
  if (missingVariables.size) reportFinding(missingVariables.size + ' variable bindings need source definitions.', 'Error')
  for (const [id, style] of Object.entries(tree.styles ?? {})) {
    if (!styleIDs.has(id)) reportFinding(style.name + ' was listed without a usable style value.')
  }
  const semanticColourBindings = matchImportedColourBindings(colourSources, bindings, project.foundations.colours, foundations.colours)
  for (const token of Object.keys(colourSources) as ColourToken[]) {
    if (project.foundations.colours[token] !== undefined && JSON.stringify(bindings[token]) !== JSON.stringify(semanticColourBindings[token])) report.tokens++
  }
  return { project: { ...project, foundations, entities }, semanticColourBindings, report }
}
