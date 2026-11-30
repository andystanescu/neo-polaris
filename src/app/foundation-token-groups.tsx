import type { ReactNode } from 'react'
import { foundationTokenLabel, groupFoundationTokens, type Category } from '../domain/catalogue.ts'

export function FoundationTokenGroups({ category, tokens, renderValue }: {
  category: Category; tokens: readonly string[]; renderValue: (token: string) => ReactNode
}) {
  const groups = groupFoundationTokens(category, tokens)
  return <div className="foundation-token-groups">{groups.map(group => <section className="foundation-token-group" key={group.id}>
    {(group.id || groups.length > 1) && <h2>{group.label}</h2>}
    <dl className="workspace-tokens">{group.tokens.map(token => <div key={token} data-search-target={encodeURIComponent(token)} tabIndex={-1}>
      <dt>{foundationTokenLabel(category, token)}</dt><dd className="foundation-value">{renderValue(token)}</dd>
    </div>)}</dl>
  </section>)}</div>
}
