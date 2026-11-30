import { useId } from 'react'
import type { ColourWorkingDraft } from '../domain/colours.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { coloursHistoryHref, recentWorkspaceVersions } from '../domain/recent-versions.ts'
import { formatHistoryDate, HistoryVersionHeading, HistoryVersionMarker } from './history-components.tsx'
import './recent-versions-panel.css'

export function RecentVersionsPanel({ workspace, draft }: { workspace: WorkspaceDraft; draft: ColourWorkingDraft | undefined }) {
  const id = useId()
  const versions = recentWorkspaceVersions(workspace, draft)
  return <section className="onboarding-panel recent-versions" aria-labelledby={id}>
    <h2 id={id}>Recent versions</h2>
    {versions.length ? <ol>
      {versions.map(version => <li key={version.href}>
        <a className="recent-version" href={version.href}>
          <span className="recent-version-rail" aria-hidden="true"><HistoryVersionMarker status={version.status} outlineSaved /></span>
          <span className="recent-version-content">
            <HistoryVersionHeading version={version}>
              {version.status === 'Published' && <><span className="recent-version-lock" aria-hidden="true" /><span className="sr-only">Read-only</span></>}
            </HistoryVersionHeading>
            <small>{version.at ? <>{version.status === 'Published' ? 'Published' : 'Saved'} <time dateTime={version.at}>{formatHistoryDate(version.at)}</time></>
              : 'Working changes in your workspace'}</small>
            <span className="recent-version-summary">{version.summary}</span>
          </span>
        </a>
      </li>)}
    </ol> : <p className="recent-version-empty">Your working draft and saved versions will appear here.</p>}
    <a className="recent-versions-history" href={coloursHistoryHref}>Open history</a>
  </section>
}
