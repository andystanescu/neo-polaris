import { categories } from './catalogue.ts'
import type { Category } from './catalogue.ts'
import type { ColourToken, Foundations, FoundationValue } from './foundations.ts'
import { colourTokenPath, lockedShadeTokens, splitColours, type Colours, type ColourWorkingDraft, type SemanticBindings } from './colours.ts'
import type { WorkspaceDraft } from './first-time-setup.ts'
import { comparableColour, matchImportedColourBindings, primitiveColours, type ColourSource, type UnmappedColourAlias } from './colour-import-mapping.ts'
import type { Project } from './project.ts'
import { emptyFoundationGroups, parseJsonFoundations, type JsonTokenFinding } from './json-foundations.ts'

export type FoundationImport = {
  foundations: Foundations
  skipped: number
  unsupported: JsonTokenFinding[]
  colourReferences?: Partial<Record<ColourToken, ColourToken>>
}

export const jsonTokenAccept = '.json,application/json'
export const jsonTokenFileHint = 'Accepted file type: JSON (.json), up to 5 MB per file.'

export type TokenFileMode = 'shared' | 'light' | 'dark'

export type ReviewedJsonFile = {
  file: Pick<File, 'name' | 'size'>
  mode: TokenFileMode
  result: FoundationImport
}

export type JsonImportReview = FoundationImport & {
  colourModes: Partial<Record<ColourToken, { light?: string; dark: string }>>
  colourSources: Partial<Record<ColourToken, { light?: ColourSource; dark?: ColourSource }>>
  conflicts: { token: string; files: string[] }[]
  lockedShades: ColourToken[]
}

export type ReviewedJsonImport = { files: ReviewedJsonFile[]; result: JsonImportReview }

export async function readJsonTokenFile(file: File, primitives?: ReadonlyMap<ColourToken, string>): Promise<ReviewedJsonFile> {
  if (file.size > 5_000_000 || !/\.json$/i.test(file.name)) {
    throw new Error('Choose a JSON tokens file up to 5 MB.')
  }
  try {
    return { file: { name: file.name, size: file.size }, mode: tokenFileMode(file.name),
      result: readWorkspaceTokens(await file.text(), primitives) }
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

export async function readJsonTokenFiles(files: readonly File[], signal: AbortSignal, existing: Colours = {}, bindings: SemanticBindings = {}) {
  const reviewed: ReviewedJsonFile[] = []
  const errors: string[] = []
  const primitives = primitiveColours(existing, bindings)
  for (const file of files) {
    if (signal.aborted) break
    try {
      reviewed.push(await readJsonTokenFile(file, primitives))
    } catch (error) {
      errors.push(`${file.name} — ${error instanceof Error ? error.message : 'Could not read this file.'}`)
    }
  }
  return { reviewed, errors }
}

function comparableValue(kind: Category, value: FoundationValue) {
  if (typeof value === 'number') return value
  if (typeof value === 'object') return JSON.stringify(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)))
  return kind === 'colours' ? comparableColour(value) : value
}

export function reconcileJsonTokenFiles(files: ReviewedJsonFile[], existing: Foundations['colours'] = {},
  locks: readonly ColourToken[] = []): JsonImportReview {
  type Candidate = { value: FoundationValue; file: string; reference: ColourToken | undefined }
  const foundations = emptyFoundationGroups()
  const conflicts: JsonImportReview['conflicts'] = []
  const colourModes: JsonImportReview['colourModes'] = {}
  const colourSources: JsonImportReview['colourSources'] = {}
  const lockedShades: ColourToken[] = []
  const protectedShades = new Set(lockedShadeTokens(existing, locks))
  const existingSemanticPaths = new Map<string, ColourToken | undefined>()
  for (const [token] of splitColours(existing).semantic) {
    const path = colourTokenPath(token)
    existingSemanticPaths.set(path, existingSemanticPaths.has(path) ? undefined : token)
  }
  for (const kind of categories) {
    const tokens = new Map<string, Map<TokenFileMode, Candidate[]>>()
    for (const { file, mode, result } of files) {
      for (const [sourceId, value] of Object.entries(result.foundations[kind] ?? {})) {
        if (value === undefined) continue
        const token = kind === 'colours' && !Object.hasOwn(existing, sourceId)
          ? existingSemanticPaths.get(colourTokenPath(sourceId as ColourToken)) ?? sourceId : sourceId
        const byMode = tokens.get(token) ?? new Map<TokenFileMode, Candidate[]>()
        const target = kind === 'colours' ? mode : 'shared'
        const group = byMode.get(target) ?? []
        group.push({ value, file: file.name, reference: kind === 'colours' ? result.colourReferences?.[sourceId as ColourToken] : undefined })
        byMode.set(target, group)
        tokens.set(token, byMode)
      }
    }
    for (const [token, byMode] of tokens) {
      if (kind === 'colours' && protectedShades.has(token as ColourToken)) {
        lockedShades.push(token as ColourToken)
        continue
      }
      const conflicting = [...byMode.values()].filter(group =>
        new Set(group.map(({ value }) => comparableValue(kind, value))).size > 1)
      if (conflicting.length) {
        conflicts.push({ token, files: [...new Set(conflicting.flatMap(group => group.map(candidate => candidate.file)))] })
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
  return { foundations, colourModes, colourSources, conflicts, lockedShades, skipped: unsupported.length, unsupported }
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

export function readWorkspaceTokens(text: string, primitives?: ReadonlyMap<ColourToken, string>): FoundationImport {
  return parseJsonFoundations(JSON.parse(text.replace(/^\uFEFF/, '')), primitives)
}
