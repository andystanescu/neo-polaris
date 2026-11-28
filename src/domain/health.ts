import { categoryNames, type Category } from './catalogue.ts'
import { resolveComposition } from './composition.ts'
import type { Project } from './project.ts'

export type HealthCounts = { fails: number; warnings: number; decisions: number }
export type HealthStatus = 'Healthy' | 'Warnings' | 'Failing'
export function healthStatus(counts: HealthCounts): HealthStatus {
  return counts.fails > 0 ? 'Failing' : counts.warnings > 0 ? 'Warnings' : 'Healthy'
}

const foundationAreas = {
  colours: ['colours'], typography: ['typography'], elevation: ['elevation'],
  spacing: ['spacing', 'sizes', 'radii', 'breakpoints'], icons: ['icons'],
} as const
type HealthAreaId = keyof typeof foundationAreas | 'components'
type Finding = { area: HealthAreaId; severity: 'fails' | 'warnings'; message: string }

function validFoundationValue(category: Category, value: unknown) {
  switch (category) {
    case 'typography':
      return typeof value === 'object' && value !== null && 'fontFamily' in value &&
        typeof value.fontFamily === 'string' && Boolean(value.fontFamily.trim())
    case 'colours': case 'elevation': case 'icons':
      return typeof value === 'string' && Boolean(value.trim())
    default:
      return typeof value === 'number' && Number.isFinite(value) && value >= 0
  }
}

export function scanWorkspace(project: Project) {
  const findings: Finding[] = []
  for (const area of Object.keys(foundationAreas) as (keyof typeof foundationAreas)[]) {
    for (const category of foundationAreas[area]) {
      for (const [token, value] of Object.entries(project.foundations[category] ?? {})) {
        if (!validFoundationValue(category, value)) {
          findings.push({ area, severity: 'fails', message: token + ' has an invalid foundation value.' })
        }
      }
    }
  }

  const versioned = new Set<string>()
  for (const version of Object.values(project.versions)) {
    if (!version) continue
    if (project.entities[version.entityId]?.kind === version.kind) versioned.add(version.entityId)
    try {
      resolveComposition(project, { entityId: version.entityId, versionId: version.id, kind: version.kind })
    } catch (error) {
      const name = project.entities[version.entityId]?.name ?? version.entityId
      findings.push({ area: 'components', severity: 'fails',
        message: name + ' v' + version.number + ' — ' + (error instanceof Error ? error.message : 'Composition could not be resolved.') })
    }
  }
  for (const entity of Object.values(project.entities)) {
    if (entity && !versioned.has(entity.id)) {
      findings.push({ area: 'components', severity: 'warnings', message: entity.name + ' has no recorded version.' })
    }
  }

  function count(items: Finding[]): HealthCounts {
    const counts = { fails: 0, warnings: 0, decisions: 0 }
    for (const item of items) counts[item.severity]++
    return counts
  }
  const ids: HealthAreaId[] = ['colours', 'typography', 'elevation', 'spacing', 'icons', 'components']
  return { findings, totals: count(findings), areas: ids.map(id => ({
    id, label: id === 'components' ? 'Components' : categoryNames[id],
    counts: count(findings.filter(finding => finding.area === id)),
  })) }
}
