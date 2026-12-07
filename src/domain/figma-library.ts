import type { SemanticBindings } from './colours.ts'
import { entityAreas } from './catalogue.ts'
import type { FigmaReport } from './figma-import.ts'
import type { FigmaDraft, Kind, Project } from './project.ts'

export type FigmaLibrarySnapshot = {
  key: string
  nodeId: string
  name: string
  entries: readonly {
    id: string
    kind: Kind
    name: string
    description?: string
    variantCount?: number
    properties?: FigmaDraft['properties']
    references?: readonly { nodeId: string; name: string; count: number }[]
  }[]
}

export function prepareFigmaLibraryImport(project: Project, source: FigmaLibrarySnapshot, semanticColourBindings: SemanticBindings) {
  const entities = { ...project.entities }
  const nameKey = (kind: Kind, name: string) => `${kind}:${name.trim().toLowerCase()}`
  const workspaceNames = new Set(Object.values(project.entities).flatMap(
    entity => entity ? [nameKey(entity.kind, entity.name)] : []))
  const sourceUrl = (id: string) => `https://www.figma.com/design/${source.key}?node-id=${id.replace(':', '-')}`
  const report: FigmaReport & { patterns: number; layouts: number; retained: number } = {
    name: source.name, url: sourceUrl(source.nodeId), tokens: 0, components: 0, patterns: 0, layouts: 0, retained: 0, findings: [],
  }
  for (const entry of source.entries) {
    const id = `figma-${source.key}-${entry.id.replace(':', '-')}`
    const url = sourceUrl(entry.id)
    const existing = entities[id]
    if (existing?.kind === entry.kind) {
      report.retained++
      continue
    }
    const target = existing ? `${id}-${entry.kind}` : id
    if (entities[target] || workspaceNames.has(nameKey(entry.kind, entry.name))) {
      report.retained++
      continue
    }
    // Earlier Figma link imports treated every source node as a component. Keep those records and their versions.
    if (existing) report.findings.push({ severity: 'Warning', message: `${entry.name} is already in Polaris as a ${existing.kind}. Its ${entry.kind} draft was added separately.` })
    entities[target] = {
      id: target, kind: entry.kind, name: entry.name,
      figmaDraft: {
        url, description: entry.description ?? '', properties: entry.properties ?? [], variants: [],
        ...(entry.variantCount ? { variantCount: entry.variantCount } : {}),
        ...(entry.references?.length ? { references: entry.references.map(({ name, count, nodeId }) => ({ name, count, url: sourceUrl(nodeId) })) } : {}),
      },
    }
    report[entityAreas[entry.kind]]++
  }
  return { project: { ...project, entities }, report, semanticColourBindings }
}
