import { splitColours, type ColourHistory } from './colours.ts'
import type { Project } from './project.ts'
import { semanticColourEntries, semanticColourGroups, summariseBackgroundContrast } from './semantic-colour-groups.ts'

export function publishedColourVersions(history: readonly ColourHistory[] = []) {
  return history.filter(revision => revision.publication)
    .sort((left, right) => (right.publication?.at ?? '').localeCompare(left.publication?.at ?? ''))
}

export function reviewColourPublication(revision: ColourHistory, project: Project) {
  const { colours, settings } = revision
  const bindings = settings?.bindings ?? {}
  const { semantic, palettes } = splitColours(colours)
  const data = semanticColourGroups(semanticColourEntries(semantic, colours, bindings), colours, bindings, settings?.groups ?? {}, project, palettes)
  const { failures } = summariseBackgroundContrast(data.backgroundChecks)
  return { ready: !revision.incomplete && data.blockers.size === 0, failures }
}

export function publishColourVersion(history: readonly ColourHistory[], id: string, project: Project, at: string, acknowledged: boolean) {
  const revision = history.find(entry => entry.savedAt === id)
  if (!revision || revision.publication) return
  const { ready, failures } = reviewColourPublication(revision, project)
  if (!ready || (failures.length > 0 && !acknowledged)) return
  return history.map(entry => entry === revision ? { ...entry, publication: { at, acknowledgedFailures: failures.length } } : entry)
}
