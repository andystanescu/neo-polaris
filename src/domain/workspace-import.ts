import { categories } from './catalogue.ts'
import type { Category } from './catalogue.ts'
import type { ColourToken, Foundations, FoundationValue } from './foundations.ts'
import { lockedShadeTokens, shadeSteps, splitColours, type Colours, type SemanticBindings } from './colours.ts'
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

type ColourSource = { value: string; reference: ColourToken | undefined }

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

function primitiveColours(colours: Colours) {
  const primitives = new Map<ColourToken, string>()
  for (const { id, shades } of splitColours(colours).palettes) {
    for (const shade of shadeSteps) {
      const value = shades[shade]
      if (value) primitives.set(`colour.${id}.${shade}`, value)
    }
  }
  return primitives
}

export async function readJsonTokenFiles(files: readonly File[], signal: AbortSignal, existing: Colours = {}) {
  const reviewed: ReviewedJsonFile[] = []
  const errors: string[] = []
  const primitives = primitiveColours(existing)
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

function comparableColour(value: string) {
  const hex = value.slice(1).toLowerCase()
  const full = hex.length <= 4 ? [...hex].map(digit => digit.repeat(2)).join('') : hex
  return full.length === 6 ? full + 'ff' : full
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
  for (const kind of categories) {
    const tokens = new Map<string, Map<TokenFileMode, Candidate[]>>()
    for (const { file, mode, result } of files) {
      for (const [token, value] of Object.entries(result.foundations[kind] ?? {})) {
        if (value === undefined) continue
        const byMode = tokens.get(token) ?? new Map<TokenFileMode, Candidate[]>()
        const target = kind === 'colours' ? mode : 'shared'
        const group = byMode.get(target) ?? []
        group.push({ value, file: file.name, reference: kind === 'colours' ? result.colourReferences?.[token as ColourToken] : undefined })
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
          return { value, reference: references.size === 1 ? references.values().next().value : undefined }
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

export function mergeImportedColourBindings(review: JsonImportReview, selected: ReadonlySet<string>,
  bindings: SemanticBindings = {}, existing: Colours = {}, finalColours: Colours = existing): SemanticBindings {
  const merged = { ...bindings }
  const primitives = primitiveColours(existing)
  const importedPrimitives = primitiveColours(review.foundations.colours)
  const byValue = new Map<string, ColourToken[]>()
  for (const [token, value] of primitives) {
    const binding = bindings[token]
    if (binding?.light || binding?.dark || binding?.darkDirect) continue
    const finalValue = finalColours[token]
    const hex = comparableColour(value)
    if (!finalValue || comparableColour(finalValue) !== hex) continue
    const matches = byValue.get(hex) ?? []
    matches.push(token)
    byValue.set(hex, matches)
  }

  for (const [token, inputs] of Object.entries(review.colourSources)) {
    if (!selected.has(token) || !inputs) continue
    const key = token as ColourToken
    if (importedPrimitives.has(key)) continue
    const next = { ...merged[key] }
    for (const mode of ['light', 'dark'] as const) {
      const source = inputs[mode]
      if (!source) continue
      const direct = mode === 'light' ? 'direct' : 'darkDirect'
      const candidates = byValue.get(comparableColour(source.value)) ?? []
      const previous = next[mode]
      const named = source.reference
      const match = named && primitives.has(named) ? candidates.find(candidate => candidate === named)
        : previous && candidates.includes(previous) ? previous : candidates.length === 1 ? candidates[0] : undefined
      delete next[mode]
      delete next[direct]
      if (match) next[mode] = match
      else if (mode === 'dark' && (!inputs.light ||
        comparableColour(inputs.light.value) !== comparableColour(source.value))) next.darkDirect = source.value
    }
    if (Object.keys(next).length) merged[key] = next
    else delete merged[key]
  }
  return merged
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
