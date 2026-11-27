import externalLink from './assets/icon-external-link.svg'

const sources = [
  { id: 'figma', initials: 'F', label: 'Figma', detail: 'Variables, text and effect styles, components and icons from one or more library files.' },
  { id: 'storybook', initials: 'Sb', label: 'Storybook', detail: 'Stories, args and docs from a published Storybook URL, matched to components by name.' },
  { id: 'github', initials: 'GH', label: 'GitHub', detail: 'Token files and component source from a repository and branch you choose.' },
] as const

type SourceId = (typeof sources)[number]['id']
type ConnectionState = 'connected' | 'checking' | 'failed'

export function SourceConnections({ states = {}, onConnect }: {
  states?: Partial<Record<SourceId, ConnectionState>>
  onConnect?: (id: SourceId) => void
}) {
  return <section className="onboarding-panel" aria-labelledby="connect-sources-heading">
    <h2 id="connect-sources-heading">Connect sources <span className="onboarding-badge">Optional</span></h2>
    <p className="onboarding-secondary">Polaris only reads from connected sources. You approve everything before it is imported.</p>
    <ul className="onboarding-list">
      {sources.map(({id, initials, label, detail}) => {
        const state = states[id]
        return <li className="onboarding-row" key={id}>
          <span className="onboarding-tile" aria-hidden="true">{initials}</span>
          <div className="onboarding-grow"><strong>{label}</strong><small>{detail}</small></div>
          {state === 'connected' || state === 'checking'
            ? <span className="onboarding-badge" role="status">{state === 'connected' ? 'Connected' : 'Checking'}</span>
            : <button className="onboarding-button" type="button" disabled={!onConnect}
                aria-label={`${state === 'failed' ? 'Retry' : 'Connect'} ${label}`} onClick={() => onConnect?.(id)}>
                <img src={externalLink} width={20} height={20} alt="" />{state === 'failed' ? 'Retry' : 'Connect'}
              </button>}
        </li>
      })}
    </ul>
  </section>
}
