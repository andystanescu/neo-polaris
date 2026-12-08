import { assetDependencyGraph, entityAssetId, transitiveAssetDependencies } from './asset-dependencies.ts'
import { resolveSemanticColours } from './colours.ts'
import type { publishedFoundationState } from './foundation-publication.ts'
import type { Project, Version } from './project.ts'
import type { ReactDownload } from './react-export.ts'

export function reactDependencyFiles(project: Project, version: Version, release: ReturnType<typeof publishedFoundationState>,
  compose: (version: Version) => ReactDownload): ReactDownload[] {
  const graph = assetDependencyGraph(project, { colourBindings: release.bindings,
    dimensions: release.dimensions?.settings, typography: release.typography, elevation: release.elevation?.entries })
  const dependencies = transitiveAssetDependencies(graph, entityAssetId(version.entityId, version.id))
  const root = compose(version)
  const files = [root]
  const names = new Set([root.name])
  for (const dependency of dependencies) {
    if (dependency.type !== 'entity' || !dependency.exists) continue
    const source = project.versions[dependency.versionId]
    if (!source) continue
    const exported = compose(source)
    const directory = `dependencies/${dependency.kind}s/`
    let name = directory + exported.name
    let index = 2
    while (names.has(name)) name = directory + index++ + '-' + exported.name
    names.add(name)
    files.push({ name, source: exported.source })
  }
  const dark = resolveSemanticColours(project.foundations.colours, release.bindings, 'dark')
  const tokens = dependencies.flatMap(asset => {
    if (asset.type !== 'foundation' || asset.kind === 'scale' || asset.kind === 'font' || asset.kind === 'branding') return []
    const { kind, token } = asset
    const value = (project.foundations[kind] as Readonly<Record<string, unknown>> | undefined)?.[token]
    if (value === undefined) return []
    const darkValue = kind === 'colours' ? dark[token as keyof typeof dark]
      : kind === 'elevation' ? release.darkElevation[token] : undefined
    return [{ kind, token, value, ...(darkValue !== undefined ? { dark: darkValue } : {}) }]
  })
  if (tokens.length) files.push({ name: 'dependencies/foundations.ts',
    source: '// Published Foundation values referenced by this export.\nexport const foundations = ' + JSON.stringify(tokens, null, 2) + ' as const\n' })
  return files
}
