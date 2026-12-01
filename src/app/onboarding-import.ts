import { describeTypography, type ColourToken, type Foundations, type FoundationValue } from '../domain/foundations.ts'
import { categories, categoryNames, foundationTokenLabel, type Category } from '../domain/catalogue.ts'
import { colourTokenPath, normaliseHex } from '../domain/colours.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { Project } from '../domain/project.ts'
import { resolveComposition } from '../domain/composition.ts'
import { emptyWorkspaceProject, type JsonImportReview } from '../domain/workspace-import.ts'
import { phaseOneEntries, phaseOneProject } from '../fixtures/phase-one.ts'
import type { ImportArea, ImportItem } from './import-rows.tsx'

type TokenItem = ImportItem & { kind: Category; token: string; value: FoundationValue }
export type ReviewArea = Omit<ImportArea, 'items'> & { items: TokenItem[] }
export type ImportJob = { id: string; label: string; count: number; run: (draft: Project) => Project }

export function getReviewAreas(foundations: Foundations, fillGaps: boolean, colourModes: JsonImportReview['colourModes'] = {}): ReviewArea[] {
  const result: ReviewArea[] = categories.map(kind => {
    const id = kind
    const label = categoryNames[kind]
    const read = (data: Foundations): TokenItem[] => Object.entries(data[kind] ?? {}).flatMap(([token, value]) => {
      if (value === undefined) return []
      const modes = kind === 'colours' ? colourModes[token as ColourToken] : undefined
      const detail = modes ? `${modes.light ? 'Light' : 'Light (existing or fallback)'} ${value} · Dark ${modes.dark}`
        : typeof value === 'number' ? `${value}px`
        : typeof value === 'object' ? describeTypography(value)
        : kind === 'icons' ? 'SVG' : value
      const selectionId = kind === 'typography' || kind === 'icons' || kind === 'elevation' ? `${kind}:${token}` : token
      const name = kind === 'colours' ? colourTokenPath(token as ColourToken) : foundationTokenLabel(kind, token)
      return [{ id: selectionId, token, label: `${name} · ${detail}`, kind, value }]
    })
    const found = read(foundations)
    const defaults = fillGaps && !found.length ? read(phaseOneProject.foundations) : []
    if (defaults.length) return { id, label, items: defaults, source: 'Polaris defaults', detail: 'Filled from Polaris defaults' }
    if (found.length) return { id, label, items: found, source: 'JSON' }
    return { id, label, items: [] }
  })
  return [...result, { id: 'components', label: 'Components', items: [] }]
}

export function getImportJobs(areas: ReviewArea[], selected: ReadonlySet<string>, useStarter: boolean): ImportJob[] {
  const jobs = areas.flatMap(area => {
    const items = area.items.filter(item => selected.has(item.id))
    if (!items.length) return []
    return [{
      id: area.id, label: area.label, count: items.length,
      run(draft: Project): Project {
        const kind = items[0]!.kind
        const imported = Object.fromEntries(items.map(item => [item.token, item.value]))
        const foundations = { ...draft.foundations, [kind]: { ...draft.foundations[kind], ...imported } }
        return { ...draft, foundations }
      },
    }]
  })
  if (useStarter) jobs.push({
    id: 'starter', label: 'Starter library', count: Object.keys(phaseOneProject.entities).length,
    run: draft => ({ ...draft, entities: phaseOneProject.entities, versions: phaseOneProject.versions }),
  })
  jobs.push({
    id: 'checks', label: 'Run checks', count: 0,
    run(draft) {
      if (useStarter) resolveComposition(draft, phaseOneEntries.layout)
      else if (!categories.some(kind => Object.keys(draft.foundations[kind] ?? {}).length)) {
        throw new Error('Choose at least one supported token, then try the import again.')
      }
      return draft
    },
  })
  return jobs
}

export function getDefaultJobs() {
  const areas = getReviewAreas(emptyWorkspaceProject.foundations, true)
  return getImportJobs(areas, new Set(areas.flatMap(area => area.items.map(item => item.id))), true)
}

export function mapStarterColours(workspace: WorkspaceDraft, selected?: ReadonlySet<string>): WorkspaceDraft {
  const foundations = workspace.project.foundations
  const colours = { ...foundations.colours }
  const bindings = { ...workspace.semanticColourBindings }
  let changed = false
  for (const [id, value] of Object.entries(phaseOneProject.foundations.colours)) {
    const token = id as ColourToken
    const hex = value && normaliseHex(value)
    if (!hex || (selected && !selected.has(id)) || bindings[token] || colours[token] !== value) continue
    const primitive: ColourToken = `colour.starter-${hex.slice(1).toLowerCase()}.500`
    if (colours[primitive] && normaliseHex(colours[primitive]) !== hex) continue
    colours[primitive] = hex
    bindings[token] = { light: primitive, dark: primitive }
    changed = true
  }
  return changed ? { ...workspace, semanticColourBindings: bindings,
    project: { ...workspace.project, foundations: { ...foundations, colours } } } : workspace
}
