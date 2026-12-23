import { canonicalFoundationToken, categories, foundationNameIndex, foundationTokenNamespace, type Category } from './catalogue.ts'
import type { ColourToken, Foundations, FoundationValue } from './foundations.ts'
import { lockedShadeTokens, resolveSemanticColours, type Colours, type ColourWorkingDraft, type SemanticBindings } from './colours.ts'
import type { WorkspaceDraft } from './first-time-setup.ts'
import { matchImportedColourBindings, primitiveColours, type ColourSource, type UnmappedColourAlias } from './colour-import-mapping.ts'
import type { Project } from './project.ts'
import { comparableFoundationValue, emptyFoundationGroups, parseJsonFoundations, type ImportedDuplicates, type JsonTokenFinding } from './json-foundations.ts'
import { platformInventoryTokens } from './platform-inventory.ts'
import type { Branding } from './branding.ts'
import { normaliseIconName } from './icon-library.ts'
import { cssComponentVersion, cssImportSelection, latestImportedComponentVersion, type CssComponentImport } from './css-component-import.ts'

export type FoundationImport = {
  foundations: Foundations
  skipped: number
  unsupported: JsonTokenFinding[]
  colourReferences?: Partial<Record<ColourToken, ColourToken>>
  duplicates?: ImportedDuplicates
  embeddedDark?: Readonly<Partial<Record<ColourToken, ColourSource>>>
  notes?: JsonTokenFinding[]
  expectedAssets?: string[]
  cssComponents?: CssComponentImport[]
  cssVariables?: Record<string, string>
  suppliedArtwork?: { path: string; selection: string }[]
}

export const jsonTokenAccept = '.json,.zip,.svg,.css,application/json,application/zip,image/svg+xml,text/css'
export const jsonTokenFileHint = 'JSON tokens, CSS stylesheets, SVG artwork, or a ZIP bundle (up to 25 MB).'

export type TokenFileMode = 'shared' | 'light' | 'dark'

export type ReviewedJsonFile = {
  file: Pick<File, 'name' | 'size'>
  mode: TokenFileMode
  result: FoundationImport
  artwork?: { path: string; icon?: string; logo?: LogoSlot; file: File }
}

export type LogoSlot = 'full' | 'dark' | 'small'
export type ImportChoices = Readonly<Record<string, string>>
export type ImportDecision = { id: string; name: string; keep: string; current?: string; options: { label: string; detail: string }[] }

export type JsonImportReview = FoundationImport & {
  colourModes: Partial<Record<ColourToken, { light?: string; dark: string }>>
  colourSources: Partial<Record<ColourToken, { light?: ColourSource; dark?: ColourSource }>>
  conflicts: { token: string; files: string[] }[]
  lockedShades: ColourToken[]
  logos?: Partial<Record<LogoSlot, ReviewedJsonFile['artwork']>>
  missingAssets?: string[]
  kept?: string[]
  decisions?: ImportDecision[]
}

export type ReviewedJsonImport = { files: ReviewedJsonFile[]; result: JsonImportReview }

export async function readJsonTokenFile(file: File, primitives?: ReadonlyMap<ColourToken, string>, existing?: Foundations): Promise<ReviewedJsonFile> {
  if (file.size > 5_000_000 || !/\.json$/i.test(file.name)) {
    throw new Error('Choose a JSON tokens file up to 5 MB.')
  }
  try {
    return { file: { name: file.name, size: file.size }, mode: tokenFileMode(file.name),
      result: readWorkspaceTokens(await file.text(), primitives, existing) }
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Could not read this JSON file. Check the format and try again.')
    throw error
  }
}

function tokenFileMode(name: string): TokenFileMode {
  const words = name.replace(/\.json$/i, '').toLowerCase().split(/[^a-z0-9]+/)
  if (words.includes('light') === words.includes('dark')) return 'shared'
  return words.includes('light') ? 'light' : 'dark'
}

export async function readJsonTokenFiles(files: readonly File[], signal: AbortSignal, existing: Colours = {}, bindings: SemanticBindings = {},
  existingFoundations?: Foundations) {
  const reviewed: ReviewedJsonFile[] = []
  const errors: string[] = []
  const primitives = primitiveColours(existing, bindings)
  for (const file of files) {
    if (signal.aborted) break
    try {
      reviewed.push(await readJsonTokenFile(file, primitives, existingFoundations))
    } catch (error) {
      errors.push(`${file.name} — ${error instanceof Error ? error.message : 'Could not read this file.'}`)
    }
  }
  return { reviewed, errors }
}

export function reconcileJsonTokenFiles(files: ReviewedJsonFile[], existing: Foundations['colours'] = {},
  locks: readonly ColourToken[] = [], existingFoundations?: Foundations, choices: ImportChoices = {}): JsonImportReview {
  type Candidate = { id: string; value: FoundationValue; file: string; reference?: ColourToken | undefined }
  const foundations = emptyFoundationGroups()
  const conflicts: JsonImportReview['conflicts'] = []
  const decisions: ImportDecision[] = []
  function pick<T>(id: string, name: string, candidates: T[], option: (candidate: T) => ImportDecision['options'][number]) {
    decisions.push({ id, name, keep: 'Skip this item', options: candidates.map(option) })
    return candidates[optionIndex(choices[id])]
  }
  const colourModes: JsonImportReview['colourModes'] = {}
  const colourSources: JsonImportReview['colourSources'] = {}
  const lockedShades: ColourToken[] = []
  const protectedShades = new Set(lockedShadeTokens(existing, locks))
  for (const kind of categories) {
    const names = foundationNameIndex(kind, kind === 'colours' ? existing : existingFoundations?.[kind])
    const tokens = new Map<string, Map<TokenFileMode, Candidate[]>>()
    for (const { file, mode, result } of files) {
      for (const [sourceId, value] of Object.entries(result.foundations[kind] ?? {})) {
        if (value === undefined) continue
        const token = canonicalFoundationToken(kind, sourceId)
        const byMode = tokens.get(token) ?? new Map<TokenFileMode, Candidate[]>()
        const target = kind === 'colours' ? result.embeddedDark?.[sourceId as ColourToken] ? 'light' : mode : 'shared'
        const group = byMode.get(target) ?? []
        group.push({ id: sourceId, value, file: file.name, reference: kind === 'colours' ? result.colourReferences?.[sourceId as ColourToken] : undefined })
        for (const duplicate of result.duplicates?.[kind]?.[sourceId] ?? []) {
          group.push({ ...duplicate, id: sourceId, file: file.name })
        }
        byMode.set(target, group)
        tokens.set(token, byMode)
      }
      if (kind === 'colours') for (const [id, source] of Object.entries(result.embeddedDark ?? {})) {
        if (!source) continue
        const token = canonicalFoundationToken(kind, id)
        const byMode = tokens.get(token) ?? new Map<TokenFileMode, Candidate[]>()
        byMode.set('dark', [...byMode.get('dark') ?? [], { ...source, id, file: file.name }])
        tokens.set(token, byMode)
      }
    }
    for (const [canonical, byMode] of tokens) {
      const incoming = [...byMode.values()].flat()
      const current = names.get(canonical) ?? []
      if (current.length > 1) {
        conflicts.push({ token: canonical, files: [...new Set(['Workspace', ...incoming.map(candidate => candidate.file)])] })
        continue
      }
      const token = current[0] ?? (kind === 'colours' ? incoming[0]?.id
        : incoming.find(candidate => foundationTokenNamespace(candidate.id).kind !== kind)?.id) ?? canonical
      if (kind === 'colours' && protectedShades.has(token as ColourToken)) {
        lockedShades.push(token as ColourToken)
        continue
      }
      const unresolved: string[] = []
      for (const [mode, group] of byMode) {
        const references = new Set(group.flatMap(item => item.reference ? [canonicalFoundationToken('colours', item.reference)] : []))
        const distinctValues = new Set(group.map(candidate => comparableFoundationValue(kind, candidate.value)))
        if (distinctValues.size < 2 && references.size < 2) continue
        const values = new Map(group.map(candidate => [
          JSON.stringify([comparableFoundationValue(kind, candidate.value),
            candidate.reference && canonicalFoundationToken('colours', candidate.reference)]), candidate,
        ]))
        const selected = pick(JSON.stringify(['file', kind, token, mode]),
          token + (mode === 'shared' ? '' : ' · ' + (mode === 'light' ? 'Light' : 'Dark')), [...values.values()],
          item => ({ label: item.file, detail: foundationDetail(kind, item.value, item.reference) }))
        if (selected) byMode.set(mode, [selected])
        else unresolved.push(...group.map(item => item.file))
      }
      if (unresolved.length) {
        conflicts.push({ token, files: [...new Set(unresolved)] })
        continue
      }
      const shared = byMode.get('shared')?.[0]?.value
      const light = byMode.get('light')?.[0]?.value ?? shared
      const dark = byMode.get('dark')?.[0]?.value
      if (kind === 'colours') {
        const key = token as ColourToken
        // Keep the current light value when the import only supplies Dark.
        const base = light ?? existing[key] ?? dark
        if (typeof base === 'string') Object.assign(foundations.colours, { [key]: base })
        const alternate = dark ?? (byMode.has('light') ? shared : undefined)
        if (typeof alternate === 'string') colourModes[key] = typeof light === 'string'
          ? { light, dark: alternate } : { dark: alternate }
        function source(mode: 'light' | 'dark'): ColourSource | undefined {
          const candidates = byMode.get(mode) ?? byMode.get('shared')
          const value = candidates?.[0]?.value
          if (typeof value !== 'string') return
          const references = new Set(candidates?.flatMap(candidate => candidate.reference ? [candidate.reference] : []))
          return { value, reference: references.size === 1 ? references.values().next().value : undefined,
            ...(references.size > 1 ? { ambiguous: true } : {}) }
        }
        const lightSource = source('light'), darkSource = source('dark')
        colourSources[key] = { ...(lightSource && { light: lightSource }), ...(darkSource && { dark: darkSource }) }
      } else {
        Object.assign(foundations[kind], { [token]: shared })
      }
    }
  }
  const unsupported = files.flatMap(({ file, result }) => result.unsupported.map(({ token, reason }) =>
    ({ token: `${file.name} · ${token}`, reason })))
  const notes = files.flatMap(({ file, result }) => (result.notes ?? []).map(({ token, reason }) =>
    ({ token: `${file.name} · ${token}`, reason })))
  const logos: NonNullable<JsonImportReview['logos']> = {}
  for (const slot of ['full', 'dark', 'small'] as const) {
    const candidates = files.flatMap(({ artwork }) => artwork?.logo === slot ? [artwork] : [])
    if (candidates.length === 1) logos[slot] = candidates[0]
    if (candidates.length > 1) {
      const token = `Logo · ${slot}`
      const selected = pick('file:logo:' + slot, token, candidates, item => ({ label: item.file.name, detail: item.path }))
      if (selected) logos[slot] = selected
      else conflicts.push({ token, files: candidates.map(artwork => artwork.path) })
    }
  }
  const suppliedArtwork = files.flatMap(({ artwork }) => {
    if (artwork?.icon && Object.hasOwn(foundations.icons, artwork.icon)) return [{ path: artwork.path, selection: 'icons:' + artwork.icon }]
    if (artwork?.logo && logos[artwork.logo] === artwork) return [{ path: artwork.path, selection: 'branding:' + artwork.logo }]
    return []
  })
  const assetName = (path: string) => normaliseIconName(path.split('/').at(-1) ?? path)
  const supplied = new Set([
    ...Object.keys(existingFoundations?.icons ?? {}).map(id => normaliseIconName(id.split(/[./]/).at(-1) ?? id)),
    ...suppliedArtwork.map(item => assetName(item.path)),
  ])
  const expectedAssets = [...new Set(files.flatMap(({ result }) => result.expectedAssets ?? []))]
  const missingAssets = expectedAssets.filter(path => !supplied.has(assetName(path)))
  const cssGroups = new Map<string, CssComponentImport[]>()
  const cssVariables = new Map<string, Set<string>>()
  for (const { result } of files) for (const [name, value] of Object.entries(result.cssVariables ?? {})) {
    const values = cssVariables.get(name) ?? new Set<string>()
    values.add(value)
    cssVariables.set(name, values)
  }
  const sharedVariables = Object.fromEntries([...cssVariables].flatMap(([name, values]) =>
    values.size === 1 ? [[name, values.values().next().value!]] : []))
  for (const candidate of files.flatMap(({ result }) => result.cssComponents ?? [])) {
    const key = componentImportName(candidate.name)
    const group = cssGroups.get(key) ?? []
    group.push({ ...candidate, variables: { ...sharedVariables, ...candidate.variables } })
    cssGroups.set(key, group)
  }
  const cssComponents = [...cssGroups.values()].flatMap(([first, ...others]) => {
    if (!first) return []
    if (!others.length) return [first]
    const candidates = [first, ...others]
    const unique = new Map(candidates.map(item => [cssSignature(cssComponentVersion(item, existingFoundations ?? emptyFoundationGroups())), item]))
    if (unique.size === 1) return [first]
    const token = first.name + ' · Component'
    const selected = pick('file:component:' + componentImportName(first.name), token, [...unique.values()],
      item => ({ label: item.source, detail: cssDetail(item) }))
    if (!selected) conflicts.push({ token, files: candidates.map(item => item.source) })
    return selected ? [selected] : []
  })
  return { foundations, colourModes, colourSources, conflicts, decisions, lockedShades, skipped: unsupported.length, unsupported,
    expectedAssets, suppliedArtwork, cssComponents,
    ...(notes.length && { notes }), ...(missingAssets.length && { missingAssets }), ...(Object.keys(logos).length && { logos }) }
}

function optionIndex(value: string | undefined) {
  return value && /^\d+$/.test(value) ? Number(value) : -1
}

function foundationDetail(kind: Category, value: FoundationValue, reference?: ColourToken) {
  if (kind === 'icons' && typeof value === 'string') return value
  return [typeof value === 'object' ? JSON.stringify(value, null, 2) : typeof value === 'number' ? value + 'px' : value, reference]
    .filter(Boolean).join(' · ')
}

function componentImportName(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

function cssSignature(version: import('./project.ts').ComponentVersion) {
  return JSON.stringify([version.contract, version.properties, version.structure, version.editor,
    version.cssImport?.findings.map(({ selector, declaration }) => [selector, declaration])], (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value)
}

function cssDetail(item: CssComponentImport) {
  return item.rules.map(rule => `${rule.selector} { ${rule.declarations.map(declaration => declaration.source).join('; ')} }`).join('\n')
}

export type ImportBaseline = Partial<Record<Category, Record<string, string>>>

function importValueSignature(kind: Category, token: string, value: FoundationValue | undefined, bindings?: SemanticBindings) {
  const mapping = kind === 'colours' ? bindings?.[token as ColourToken] : undefined
  return JSON.stringify([value === undefined ? null : comparableFoundationValue(kind, value),
    mapping?.light, mapping?.dark, mapping?.direct, mapping?.darkDirect])
}

export function protectWorkspaceImports(review: JsonImportReview, workspace: WorkspaceDraft, brandingDraft?: Branding,
  choices: ImportChoices = {}, published: Foundations = workspace.project.foundations): JsonImportReview {
  const foundations = emptyFoundationGroups()
  const kept: string[] = []
  const colourSources = { ...review.colourSources }
  const decisions = [...review.decisions ?? []]
  const conflicts = [...review.conflicts]
  function useIncoming(id: string, name: string, current: string, incoming: ImportDecision['options'][number]) {
    decisions.push({ id, name, keep: 'Keep workspace item', options: [{ ...incoming, label: 'Use ' + incoming.label }],
      current })
    return choices[id] === '0'
  }
  const bindings = workspace.semanticColourBindings ?? {}
  const light = resolveSemanticColours(workspace.project.foundations.colours, bindings, 'light')
  const dark = resolveSemanticColours(workspace.project.foundations.colours, bindings, 'dark')
  for (const kind of categories) {
    const current: Readonly<Partial<Record<string, FoundationValue>>> = workspace.project.foundations[kind] ?? {}
    for (const [token, value] of Object.entries(review.foundations[kind] ?? {})) {
      if (value === undefined) continue
      const id = canonicalFoundationToken(kind, token)
      const previous = workspace.importBaseline?.[kind]?.[id]
      const existing = Object.hasOwn(current, token) ? current[token] : undefined
      const key = token as ColourToken
      const mapping = kind === 'colours' ? workspace.semanticColourBindings?.[key] : undefined
      const sources = kind === 'colours' ? review.colourSources[key] : undefined
      const modes = (['light', 'dark'] as const).flatMap(mode => {
        const source = sources?.[mode]
        if (!source) return []
        const rendered = mode === 'light' ? light[key] : dark[key]
        return [{ mode, source, rendered, reference: mapping?.[mode] }]
      })
      const differs = existing !== undefined && (
        (!modes.length || modes.some(item => item.mode === 'light')) &&
          comparableFoundationValue(kind, existing) !== comparableFoundationValue(kind, value) ||
        modes.some(({ source, rendered, reference }) => source.ambiguous || (rendered !== undefined &&
          comparableFoundationValue('colours', rendered) !== comparableFoundationValue('colours', source.value)) ||
          Boolean(source.reference && (!reference || canonicalFoundationToken('colours', reference) !== canonicalFoundationToken('colours', source.reference))))
      )
      const describeModes = (incoming: boolean) => modes.map(({ mode, source, rendered, reference }) =>
        (mode === 'light' ? 'Light' : 'Dark') + ' · ' +
        foundationDetail(kind, incoming ? source.value : rendered ?? '', incoming ? source.reference : reference)).join('\n')
      if (differs && useIncoming(JSON.stringify(['workspace', kind, id]), token,
        describeModes(false) || foundationDetail(kind, existing),
        { label: 'imported value', detail: describeModes(true) || foundationDetail(kind, value) })) {
        Object.assign(foundations[kind], { [token]: value })
        continue
      }
      if (existing === undefined && previous === undefined) {
        Object.assign(foundations[kind], { [token]: value })
        continue
      }
      if (differs || existing === undefined) kept.push(token)
      if (kind === 'colours') delete colourSources[key]
    }
  }
  const logos = { ...review.logos }
  const saved = workspace.brandingHistory?.[0]?.branding
  for (const slot of ['full', 'dark', 'small'] as const) {
    const asset = (branding: Branding | undefined) => slot === 'small' ? branding?.small : branding?.artwork[slot === 'full' ? 'light' : 'dark']
    const current = asset(brandingDraft) ?? asset(saved)
    const incoming = logos[slot]
    if (incoming && current && !useIncoming('workspace:logo:' + slot, 'Logo · ' + slot, current.filename,
      { label: 'imported artwork', detail: incoming.path })) {
      delete logos[slot]
      kept.push(`Logo · ${slot}`)
    }
  }
  const available = new Set(Object.keys({ ...workspace.project.foundations.icons, ...review.foundations.icons })
    .map(id => normaliseIconName(id.split(/[./]/).at(-1) ?? id)))
  for (const item of review.suppliedArtwork ?? []) available.add(normaliseIconName(item.path.split('/').at(-1) ?? item.path))
  const missingAssets = [...new Set([...(workspace.pendingImportAssets ?? []), ...(review.expectedAssets ?? [])])]
    .filter(path => !available.has(normaliseIconName(path.split('/').at(-1) ?? path)))
  const cssComponents = review.cssComponents?.flatMap(item => {
    const entities = Object.values(workspace.project.entities).filter(entity => entity?.kind === 'component' &&
      (entity.id === item.id || componentImportName(entity.name) === componentImportName(item.name)))
    const existing = entities.find(entity => entity?.id === item.id) ?? (entities.length === 1 ? entities[0] : undefined)
    if (!existing) {
      if (entities.length > 1) {
        conflicts.push({ token: item.name, files: ['Workspace', item.source] })
        return []
      }
      return workspace.importedCssComponents?.includes(item.id) ? [] : [item]
    }
    const version = latestImportedComponentVersion(workspace.project, existing.id)
    if (version && cssSignature(version) === cssSignature(cssComponentVersion(item, published))) return []
    if (useIncoming('workspace:component:' + item.id, item.name + ' · Component',
      version ? JSON.stringify({ properties: version.properties, editor: version.editor, structure: version.structure }, null, 2)
        : 'Workspace component',
      { label: 'imported component from ' + item.source, detail: cssDetail(item) })) return [{ ...item, replaceId: existing.id }]
    kept.push(item.name + ' · Component')
    return []
  })
  return { ...review, foundations, colourSources, logos, kept, decisions, conflicts, missingAssets, ...(cssComponents && { cssComponents }) }
}

export function recordWorkspaceImport(workspace: WorkspaceDraft, review: JsonImportReview, selected: ReadonlySet<string>): WorkspaceDraft {
  const baseline = { ...workspace.importBaseline }
  for (const kind of categories) {
    const added: Record<string, string> = {}
    const current: Readonly<Partial<Record<string, FoundationValue>>> = workspace.project.foundations[kind] ?? {}
    for (const token of Object.keys(review.foundations[kind] ?? {})) {
      const selection = kind === 'typography' || kind === 'elevation' || kind === 'icons' ? `${kind}:${token}` : token
      if (!selected.has(selection) || current[token] === undefined) continue
      added[canonicalFoundationToken(kind, token)] = kind === 'icons' ? 'imported'
        : importValueSignature(kind, token, current[token], workspace.semanticColourBindings)
    }
    if (Object.keys(added).length) baseline[kind] = { ...baseline[kind], ...added }
  }
  const iconNames = new Set(Object.keys(workspace.project.foundations.icons ?? {}).map(name => normaliseIconName(name.split(/[./]/).at(-1) ?? name)))
  const branding = workspace.brandingHistory?.[0]?.branding
  for (const asset of [branding?.small, branding?.artwork.light, branding?.artwork.dark]) {
    if (asset) iconNames.add(normaliseIconName(asset.filename))
  }
  for (const item of review.suppliedArtwork ?? []) {
    const icon = item.selection.startsWith('icons:') && Object.hasOwn(workspace.project.foundations.icons ?? {}, item.selection.slice(6))
    if (icon) iconNames.add(normaliseIconName(item.path.split('/').at(-1) ?? item.path))
  }
  const pendingImportAssets = [...new Set([...(workspace.pendingImportAssets ?? []), ...(review.expectedAssets ?? [])])]
    .filter(path => !iconNames.has(normaliseIconName(path.split('/').at(-1) ?? path)))
  const importedCssComponents = [...new Set([...(workspace.importedCssComponents ?? []), ...(review.cssComponents ?? [])
    .filter(item => selected.has(cssImportSelection(item.id)) && workspace.project.entities[item.replaceId ?? item.id]).map(item => item.id)])]
  return { ...workspace, importBaseline: baseline, pendingImportAssets, importedCssComponents }
}

export function reviewImportedColourMappings(review: JsonImportReview, selected: ReadonlySet<string>,
  bindings: SemanticBindings = {}, existing: Colours = {}, finalColours: Colours = existing) {
  const importedPrimitives = primitiveColours(review.foundations.colours)
  const sources = Object.fromEntries(Object.entries(review.colourSources).filter(([token]) =>
    selected.has(token) && (!importedPrimitives.has(token as ColourToken) || bindings[token as ColourToken])))
  const unmapped: UnmappedColourAlias[] = []
  return { bindings: matchImportedColourBindings(sources, bindings, existing, finalColours, unmapped), unmapped }
}

export function mergeImportedColourBindings(review: JsonImportReview, selected: ReadonlySet<string>,
  bindings: SemanticBindings = {}, existing: Colours = {}, finalColours: Colours = existing): SemanticBindings {
  return reviewImportedColourMappings(review, selected, bindings, existing, finalColours).bindings
}

export function rebaseColourDraftAfterImport(before: WorkspaceDraft, after: WorkspaceDraft, draft: ColourWorkingDraft | undefined) {
  if (!draft) return
  const { colours: oldColours } = before.project.foundations
  const { colours: importedColours } = after.project.foundations
  const oldBindings = before.semanticColourBindings ?? {}, importedBindings = after.semanticColourBindings ?? {}
  const colours = { ...draft.colours }, bindings = { ...draft.bindings }
  const keys = new Set([...Object.keys(importedColours), ...Object.keys(oldColours),
    ...Object.keys(importedBindings), ...Object.keys(oldBindings)] as ColourToken[])
  const matchKeys = ['light', 'dark', 'direct', 'darkDirect', 'background'] as const
  for (const token of keys) {
    const previous = oldColours[token], value = importedColours[token]
    if (previous !== value && colours[token] === previous && !draft.locks.includes(token)) {
      if (value === undefined) delete colours[token]
      else colours[token] = value
    }
    // A removed token is an intentional edit in the working draft.
    if (colours[token] === undefined) continue
    const previousMapping = oldBindings[token], importedMapping = importedBindings[token], draftMapping = bindings[token]
    if (matchKeys.every(key => previousMapping?.[key] === draftMapping?.[key])) {
      if (importedMapping) bindings[token] = importedMapping
      else delete bindings[token]
    }
  }
  return { ...draft, colours, bindings }
}

export const emptyWorkspaceProject: Project = {
  schemaVersion: 1,
  foundations: { colours: {}, spacing: {}, radii: {}, breakpoints: {} },
  entities: {},
  versions: {},
}

export function readWorkspaceTokens(text: string, primitives?: ReadonlyMap<ColourToken, string>, existing?: Foundations): FoundationImport {
  const json: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
  const inventory = platformInventoryTokens(json)
  if (!inventory) return parseJsonFoundations(json, primitives, existing)
  const light = parseJsonFoundations(inventory.light, primitives, existing)
  const dark = parseJsonFoundations(inventory.dark, primitives, existing)
  const darkNames = new Set(inventory.darkNames)
  const embeddedDark = Object.fromEntries(Object.entries(dark.foundations.colours).flatMap(([token, value]) =>
    darkNames.has(token) && value !== undefined ? [[token, { value, reference: dark.colourReferences[token as ColourToken] }]] : []))
  const unsupported = [...inventory.unsupported, ...light.unsupported,
    ...dark.unsupported.filter(finding => darkNames.has(finding.token)).map(finding => ({ ...finding, token: finding.token + ' · Dark' }))]
  return { ...light, embeddedDark, unsupported, skipped: unsupported.length, notes: inventory.notes, expectedAssets: inventory.expectedAssets }
}
