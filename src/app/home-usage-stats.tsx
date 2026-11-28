import type { Entity, Project } from '../domain/project.ts'
import type { HealthCounts } from '../domain/health.ts'
import { UsageStat } from './usage-stat.tsx'

export function HomeUsageStats({ project, totals, scanState }: { project: Project; totals: HealthCounts | undefined; scanState: 'loading' | 'error' | 'ready' | 'empty' }) {
  const components = Object.values(project.entities).filter((entity): entity is Entity => entity?.kind === 'component')
  const componentIds = new Set(components.map(component => component.id))
  const versionCount = Object.values(project.versions).filter(version =>
    version?.kind === 'component' && componentIds.has(version.entityId)).length
  const colourCount = Object.keys(project.foundations.colours).length
  const { spacing, sizes, radii, breakpoints, typography, icons } = project.foundations
  const dimensionCount = [spacing, sizes, radii, breakpoints].reduce((count, group) => count + Object.keys(group ?? {}).length, 0)
  const tokenCount = colourCount + dimensionCount

  return <section className="home-usage-stats" role="group" aria-label="At a glance">
    <div className="home-usage-stat-grid">
      <UsageStat label="Components" value={components.length} href="#components"
        meta={`${versionCount} recorded ${versionCount === 1 ? 'version' : 'versions'}`} />
      <UsageStat label="Tokens" value={tokenCount} href="#foundations"
        meta={`${colourCount} colour, ${dimensionCount} dimension`} />
      <UsageStat label="Icons" {...(icons ? { value: Object.keys(icons).length }
        : { state: 'empty', meta: 'Icon inventory unavailable' })} />
      <UsageStat label="Type styles" {...(typography ? { value: Object.keys(typography).length }
        : { state: 'empty', meta: 'Type style inventory unavailable' })} />
      <UsageStat label="Fail a check" {...(totals ? { value: totals.fails } : { state: scanState === 'ready' ? 'empty' : scanState })} />
      <UsageStat label="Warnings" {...(totals ? { value: totals.warnings } : { state: scanState === 'ready' ? 'empty' : scanState })} />
    </div>
  </section>
}
