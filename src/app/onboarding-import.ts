import { listFoundationOptions } from '../domain/foundations.ts'
import type { FoundationKind, Foundations } from '../domain/foundations.ts'
import type { Project } from '../domain/project.ts'
import { resolveComposition } from '../domain/composition.ts'
import { emptyWorkspaceProject } from '../domain/workspace-import.ts'
import { phaseOneEntries, phaseOneProject } from '../fixtures/phase-one.ts'
import type { ImportArea, ImportItem } from './import-rows.tsx'

type TokenItem = ImportItem & { kind: FoundationKind; value: string | number }
export type ReviewArea = Omit<ImportArea, 'items'> & { items: TokenItem[] }
export type ImportJob = { id: string; label: string; count: number; run: (draft: Project) => Project }

const areas: ReadonlyArray<{ id: string; label: string; kinds: FoundationKind[] }> = [
  { id: 'colours', label: 'Colours', kinds: ['colours'] },
  { id: 'typography', label: 'Typography', kinds: [] },
  { id: 'dimensions', label: 'Spacing & radius', kinds: ['spacing', 'radii', 'breakpoints'] },
  { id: 'elevation', label: 'Elevation', kinds: [] },
  { id: 'icons', label: 'Icons', kinds: [] },
  { id: 'components', label: 'Components', kinds: [] },
]

export function getReviewAreas(foundations: Foundations, fillGaps: boolean): ReviewArea[] {
  return areas.map(({ id, label, kinds }) => {
    const read = (data: Foundations) => kinds.flatMap(kind =>
      listFoundationOptions(data, kind).map(({ token, value }) => ({
        id: token, label: `${token} · ${value}${kind === 'colours' ? '' : 'px'}`, kind, value,
      })))
    const found = read(foundations)
    const defaults = fillGaps && !found.length ? read(phaseOneProject.foundations) : []
    if (defaults.length) return { id, label, items: defaults, source: 'Polaris defaults', detail: 'Filled from Polaris defaults' }
    if (found.length) return { id, label, items: found, source: 'JSON file' }
    return { id, label, items: [] }
  })
}

export function getImportJobs(areas: ReviewArea[], selected: ReadonlySet<string>, useStarter: boolean): ImportJob[] {
  const jobs = areas.flatMap(area => {
    const items = area.items.filter(item => selected.has(item.id))
    if (!items.length) return []
    return [{
      id: area.id, label: area.label, count: items.length,
      run(draft: Project): Project {
        const foundations = structuredClone(draft.foundations)
        for (const item of items) Object.assign(foundations[item.kind], { [item.id]: item.value })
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
      else if (!Object.keys(draft.foundations).some(kind => Object.keys(draft.foundations[kind as FoundationKind]).length)) {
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
