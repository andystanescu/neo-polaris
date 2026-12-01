import { categoryNames, entityAreas, type Category } from './catalogue.ts'
import { splitColours, type SemanticBindings } from './colours.ts'
import { resolveComposition } from './composition.ts'
import { MissingFoundationToken, type ColourToken } from './foundations.ts'
import type { Project } from './project.ts'
import { docSectionRequirement, type Documentation } from './documentation.ts'
import { semanticColourEntries, semanticColourGroups, summariseBackgroundContrast } from './semantic-colour-groups.ts'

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
export type FindingCategory = 'foundations' | 'components' | 'patterns' | 'layouts'
export type FindingGroup = 'colour' | 'size' | 'documentation' | 'other'
export type DocumentationSource = 'draft' | 'saved' | 'published'
const documentationSourceLabels: Record<DocumentationSource, string> = {
  draft: 'Current draft', saved: 'Current saved version', published: 'Published version',
}
export type DocumentationIssue = { id: string; title: string; status: 'missing' | 'review'; href: string; source: DocumentationSource }
export type HealthFinding = {
  id: string; area: HealthAreaId; category: FindingCategory; group: FindingGroup; location: string; severity: keyof HealthCounts
  title: string; detail: string; href: string; affected?: number
}

function validFoundationValue(category: Category, value: unknown) {
  switch (category) {
    case 'typography': {
      if (typeof value !== 'object' || value === null) return false
      const fields = Object.entries(value)
      return fields.some(([key]) => key !== 'lineHeightUnit') && fields.every(([key, field]) => {
        if (key === 'fontFamily') return typeof field === 'string' && Boolean(field.trim())
        if (key === 'fontStyle') return field === 'normal' || field === 'italic' || field === 'oblique'
        if (key === 'lineHeightUnit') return field === 'px' && 'lineHeight' in value
        if (typeof field !== 'number' || !Number.isFinite(field)) return false
        return key === 'letterSpacing' || (key === 'fontWeight' ? field >= 1 && field <= 1000 : field >= 0)
      })
    }
    case 'colours': case 'elevation': case 'icons':
      return typeof value === 'string' && Boolean(value.trim())
    default:
      return typeof value === 'number' && Number.isFinite(value) && value >= 0
  }
}

export function scanWorkspace(project: Project, bindings: SemanticBindings = {}, colourDocumentation?: Documentation,
  documentationIssues: readonly DocumentationIssue[] = [], excludedPairs: readonly string[] = []) {
  const findings: HealthFinding[] = []
  for (const area of Object.keys(foundationAreas) as (keyof typeof foundationAreas)[]) {
    for (const category of foundationAreas[area]) {
      for (const [token, value] of Object.entries(project.foundations[category] ?? {})) {
        if (!validFoundationValue(category, value)) {
          const group = area === 'colours' ? 'colour' : area === 'spacing' ? 'size' : 'other'
          findings.push({ id: JSON.stringify([category, token]), area, category: 'foundations', group, location: categoryNames[category], severity: 'fails',
            title: `${token} has an invalid value`, detail: 'Review the saved value in Foundations.',
            href: `#foundations/${category}/${encodeURIComponent(token)}` })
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
      const entity = project.entities[version.entityId]
      const title = `${entity?.name ?? version.entityId} v${version.number}`
      const detail = error instanceof Error ? error.message : 'Composition could not be resolved.'
      const location = version.kind === 'component' ? 'Components' : version.kind === 'pattern' ? 'Patterns' : 'Layouts'
      const href = '#' + location.toLowerCase() + (entity ? `/${encodeURIComponent(version.entityId)}${version.kind === 'component' ? '/configure' : ''}` : '')
      const tokenKind = error instanceof MissingFoundationToken ? error.token.split('.')[0] : undefined
      const group = tokenKind === 'colour' ? 'colour' : /^(size|spacing|radius|breakpoint)$/.test(tokenKind ?? '') ? 'size' : 'other'
      findings.push({ id: `version:${version.id}`, area: 'components', category: entityAreas[version.kind], group, location, severity: 'fails', title, detail, href })
    }
  }
  for (const entity of Object.values(project.entities)) {
    if (entity && !versioned.has(entity.id)) {
      const location = entity.kind === 'component' ? 'Components' : entity.kind === 'pattern' ? 'Patterns' : 'Layouts'
      findings.push({ id: `entity:${entity.id}`, area: 'components', category: entityAreas[entity.kind], group: 'other', location, severity: 'warnings', title: `${entity.name} has no recorded version`,
        detail: 'Open the item to review its draft.',
        href: `#${location.toLowerCase()}/${encodeURIComponent(entity.id)}` })
    }
  }

  const colours = project.foundations.colours
  const { semantic, palettes } = splitColours(colours)
  const entries = semanticColourEntries(semantic, colours, bindings)
  const { backgroundChecks } = semanticColourGroups(entries, colours, bindings, {}, project, palettes, excludedPairs)
  const backgroundContrast = summariseBackgroundContrast(backgroundChecks)
  for (const { foreground, background, mode, ratio, threshold } of backgroundContrast.failures) {
    const modeName = mode === 'light' ? 'Light' : 'Dark'
    const path = (token: ColourToken) => token.slice('colour.'.length).replaceAll('.', '/')
    findings.push({ id: JSON.stringify([foreground, background, mode]), area: 'colours', category: 'foundations', group: 'colour', location: 'Colours › Semantic', severity: 'warnings',
      title: `${path(foreground)} is ${ratio.toFixed(2)}:1 on ${path(background)}`, detail: `${modeName} mode. WCAG AA requires ${threshold}:1.`,
      href: `#foundations/colours/${encodeURIComponent(foreground)}` })
  }

  const decisions = docSectionRequirement('decisions', colourDocumentation) === 'not-applicable' ? [] : colourDocumentation?.written?.decisions
  for (const block of decisions ?? []) {
    const detail = block.body.trim()
    if (!detail) continue
    const title = block.label.trim() || 'Open colour decision'
    findings.push({ id: `colour-decision:${block.id}`, area: 'colours', category: 'foundations', group: 'documentation',
      location: 'Colours › Docs · Published version', severity: 'decisions',
      title, detail, href: '#library/colours-doc/decisions' })
  }

  for (const issue of documentationIssues) {
    findings.push({ id: `colour-doc:${issue.source}:${issue.id}`, area: 'colours', category: 'foundations', group: 'documentation',
      location: `Colours › Docs · ${documentationSourceLabels[issue.source]}`,
      severity: 'warnings', title: issue.title, detail: issue.status === 'missing' ? 'Required section missing.' : 'Needs review.', href: issue.href })
  }

  function count(items: HealthFinding[]): HealthCounts {
    const counts = { fails: 0, warnings: 0, decisions: 0 }
    for (const item of items) counts[item.severity]++
    return counts
  }
  const ids: HealthAreaId[] = ['colours', 'typography', 'elevation', 'spacing', 'icons', 'components']
  return { findings, backgroundContrast, totals: count(findings), areas: ids.map(id => ({
    id, label: id === 'components' ? 'Components' : categoryNames[id],
    counts: count(findings.filter(finding => finding.area === id)),
  })) }
}
