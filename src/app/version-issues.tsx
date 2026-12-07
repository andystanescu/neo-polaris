import './version-issues.css'

export function VersionIssues({ issues }: { issues: readonly (string | undefined)[] }) {
  const messages = [...new Set(issues.filter(Boolean))]
  if (!messages.length) return null
  return <div className="version-issues" role="status">
    <strong>{messages.length === 1 ? 'Needs attention' : 'Issues to review'}</strong>
    <ul>{messages.map(message => <li key={message}>{message}</li>)}</ul>
  </div>
}
