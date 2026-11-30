import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { docSectionRequirement } from '../domain/documentation.ts'
import type { Entity, Project } from '../domain/project.ts'
import { currentVersion } from './catalogue.tsx'
import { AttentionRow } from './attention-row.tsx'

const openCalls = '#foundations/colours/docs/decisions'

export function WorkspaceProposals({ workspace }: { workspace: WorkspaceDraft }) {
  const docs = workspace.colourDocumentation
  const decisions = docSectionRequirement('decisions', docs) === 'not-applicable' ? [] : docs?.written?.decisions?.filter(block => block.body.trim()) ?? []
  return <section className="onboarding-panel workspace-proposals" aria-labelledby="open-colour-decisions">
    <h2 id="open-colour-decisions">Open colour decisions</h2>
    {decisions.length > 0 ? <ul className="attention-list">{decisions.map(block =>
      <AttentionRow key={block.id} severity="decisions" title={block.label.trim() || 'Open colour decision'}
        detail={block.body.trim()} location="Colours › Docs" href={openCalls} />)}
    </ul> : <p>No saved colour decisions yet.</p>}
    <p><a href={openCalls}>Record an open call in Colours Docs</a></p>
  </section>
}

export function WorkspaceCompleteness({ project }: { project: Project }) {
  const components = Object.values(project.entities).filter((entity): entity is Entity => entity?.kind === 'component')
  return <section className="onboarding-panel" aria-labelledby="component-completeness">
    <h2 id="component-completeness">Component accessibility</h2>
    {components.length > 0 ? <dl className="workspace-tokens">{components.map(entity => {
      const version = currentVersion(project, entity)
      const href = `#components/${encodeURIComponent(entity.id)}${version ? '/accessibility' : ''}`
      const guidance = version?.contract.accessibility.some(note => note.trim())
      return <div key={entity.id}>
        <dt><a href={href}>{entity.name}</a></dt>
        <dd>{guidance ? 'Guidance recorded' : version ? 'Accessibility guidance missing' : 'No saved version'}</dd>
      </div>
    })}</dl> : <p>No components in this workspace yet.</p>}
  </section>
}
