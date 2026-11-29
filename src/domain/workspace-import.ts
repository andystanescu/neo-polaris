import { categories } from './catalogue.ts'
import type { Category } from './catalogue.ts'
import type { ColourToken, Foundations, FoundationValue } from './foundations.ts'
import type { SemanticBindings } from './colours.ts'
import type { Project } from './project.ts'
import { emptyFoundationGroups, parseJsonFoundations, type JsonTokenFinding } from './json-foundations.ts'

export type FoundationImport = {
  foundations: Foundations
  skipped: number
  unsupported: JsonTokenFinding[]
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
  conflicts: { token: string; files: string[] }[]
}

export type ReviewedJsonImport = { files: ReviewedJsonFile[]; result: JsonImportReview }

export async function readJsonTokenFile(file: File): Promise<ReviewedJsonFile> {
  if (file.size > 5_000_000 || !/\.json$/i.test(file.name)) {
    throw new Error('Choose a JSON tokens file up to 5 MB.')
  }
  try {
    return { file: { name: file.name, size: file.size }, mode: tokenFileMode(file.name),
      result: readWorkspaceTokens(await file.text()) }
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

export async function readJsonTokenFiles(files: readonly File[], signal: AbortSignal) {
  const reviewed: ReviewedJsonFile[] = []
  const errors: string[] = []
  for (const file of files) {
    if (signal.aborted) break
    try {
      reviewed.push(await readJsonTokenFile(file))
    } catch (error) {
      errors.push(`${file.name} — ${error instanceof Error ? error.message : 'Could not read this file.'}`)
    }
  }
  return { reviewed, errors }
}

function comparableValue(kind: Category, value: FoundationValue) {
  if (typeof value === 'number') return value
  if (typeof value === 'object') return JSON.stringify(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)))
  if (kind !== 'colours') return value
  const hex = value.slice(1).toLowerCase()
  const full = hex.length <= 4 ? [...hex].map(digit => digit.repeat(2)).join('') : hex
  return full.length === 6 ? full + 'ff' : full
}

export function reconcileJsonTokenFiles(files: ReviewedJsonFile[], existing: Foundations['colours'] = {}): JsonImportReview {
  type Candidate = { value: FoundationValue; file: string }
  const foundations = emptyFoundationGroups()
  const conflicts: JsonImportReview['conflicts'] = []
  const colourModes: JsonImportReview['colourModes'] = {}
  for (const kind of categories) {
    const tokens = new Map<string, Map<TokenFileMode, Candidate[]>>()
    for (const { file, mode, result } of files) {
      for (const [token, value] of Object.entries(result.foundations[kind] ?? {})) {
        if (value === undefined) continue
        const byMode = tokens.get(token) ?? new Map<TokenFileMode, Candidate[]>()
        const target = kind === 'colours' ? mode : 'shared'
        const group = byMode.get(target) ?? []
        group.push({ value, file: file.name })
        byMode.set(target, group)
        tokens.set(token, byMode)
      }
    }
    for (const [token, byMode] of tokens) {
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
      } else {
        Object.assign(foundations[kind], { [token]: shared })
      }
    }
  }
  const unsupported = files.flatMap(({ file, result }) => result.unsupported.map(({ token, reason }) =>
    ({ token: `${file.name} · ${token}`, reason })))
  return { foundations, colourModes, conflicts, skipped: unsupported.length, unsupported }
}

export function mergeImportedColourBindings(review: JsonImportReview, selected: ReadonlySet<string>,
  bindings: SemanticBindings = {}): SemanticBindings {
  const merged = { ...bindings }
  for (const [token, direct] of Object.entries(review.foundations.colours)) {
    if (!selected.has(token) || !direct) continue
    const key = token as ColourToken
    const existing = merged[key]
    const modes = review.colourModes[key]
    if (!modes && !existing) continue
    const next = { ...existing }
    if (!modes || modes.light !== undefined) {
      delete next.light
      delete next.direct
    }
    if (modes) {
      delete next.dark
      next.darkDirect = modes.dark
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

export function readWorkspaceTokens(text: string): FoundationImport {
  return parseJsonFoundations(JSON.parse(text.replace(/^\uFEFF/, '')))
}