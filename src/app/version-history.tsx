import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { compareHistoryPair, type HistoryChange } from '../domain/colour-history.ts'
import { HistoryBadge, HistoryChangeCount, HistoryCompareBar, HistoryDependencyRow, HistoryDiffGroup, HistoryDiffRow,
  HistoryTimelineItem, HistoryValueCompare, type HistoryVersion } from './history-components.tsx'
import { OptionChip } from './option-chip.tsx'
import { ComplianceRow } from './compliance-row.tsx'
import './version-history.css'

const filters = ['all', 'added', 'changed', 'removed'] as const
const format = { all: 'All', added: 'Added', changed: 'Changed', removed: 'Removed' }
const drawerQuery = '(width < 1280px)'

function subscribeDrawer(onChange: () => void) {
  const query = window.matchMedia(drawerQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function readSelection() {
  const query = new URLSearchParams(window.location.hash.split('?')[1])
  return {
    from: query.get('from') ?? undefined, to: query.get('to') ?? undefined,
    custom: query.get('compare') === 'custom', row: query.get('change') ?? undefined,
    release: query.get('compare') === 'published',
  }
}

export function VersionHistory({ versions, groups, getChanges, publishedIds = [], onPublish, onRestore, onRestoreVersion,
  preferDraft = false, versionsDescription }: {
  versions: readonly HistoryVersion[]; groups: readonly string[]
  getChanges: (from: string | undefined, to: string) => readonly HistoryChange[]
  onRestore?: (change: HistoryChange, source: string) => void
  onRestoreVersion?: (version: string) => void
  publishedIds?: readonly string[]; onPublish?: (id: string, label: string) => void
  preferDraft?: boolean; versionsDescription?: string
}) {
  const [selection, setSelection] = useState(readSelection)
  const [filter, setFilter] = useState<typeof filters[number]>('all')
  const [showAffected, setShowAffected] = useState(false)
  const [showChecks, setShowChecks] = useState(false)
  const drawer = useSyncExternalStore(subscribeDrawer, () => window.matchMedia(drawerQuery).matches)
  const dialog = useRef<HTMLDialogElement>(null)
  const ids = useMemo(() => versions.map(version => version.id), [versions])
  const linkedReleases = selection.release && selection.from && selection.to && selection.from !== selection.to
    && publishedIds.includes(selection.from) && publishedIds.includes(selection.to)
  const draftId = preferDraft && versions[0]?.status === 'Unsaved' ? versions[0].id : undefined
  const defaultReleases = !selection.to && !draftId && publishedIds.length > 1
  const releaseComparison = Boolean(linkedReleases || defaultReleases)
  const range = releaseComparison ? { from: linkedReleases ? selection.from : publishedIds[1], to: linkedReleases ? selection.to : publishedIds[0] }
    : compareHistoryPair(ids, selection.from, selection.to ?? draftId ?? publishedIds[0], selection.custom)
  const from = versions.find(version => version.id === range.from)
  const to = versions.find(version => version.id === range.to)
  const custom = selection.custom && Boolean(from)
  const changes = useMemo(() => to ? getChanges(from?.id, to.id) : [], [getChanges, from?.id, to?.id])
  const changeVersions = useMemo(() => {
    const changedIn = new Map<string, string>()
    if (!to || !from || !custom) return changedIn
    const start = ids.indexOf(from.id), end = ids.indexOf(to.id)
    for (let index = start - 1; index >= end; index--) {
      const version = versions[index]
      if (!version) continue
      for (const change of getChanges(ids[index + 1], version.id)) changedIn.set(change.id, version.label)
    }
    return changedIn
  }, [custom, from, to, getChanges, ids, versions])
  const visible = changes.filter(change => filter === 'all' || filter === change.kind)
  const active = visible.find(change => change.id === selection.row) ?? groups.flatMap(group => visible.filter(change => change.group === group))[0]
  const checks = active?.checks ?? []
  const canRestore = onRestore && from && active?.before && !active.derived && active.restorable !== false
  const dependencies = [...new Map(changes.flatMap(change => (change.related ?? []).map(dependency => [dependency.id, dependency] as const))).values()]
  const counts = {
    added: changes.filter(change => change.kind === 'added' && !change.derived).length,
    changed: changes.filter(change => change.kind === 'changed' && !change.derived).length,
    removed: changes.filter(change => change.kind === 'removed' && !change.derived).length,
    affected: dependencies.length,
  }

  useEffect(() => {
    function syncSelection() {
      if (!window.location.hash.split('?')[0]?.endsWith('/history')) return
      const next = readSelection()
      setSelection(next)
      setFilter('all')
      setShowChecks(false)
      setShowAffected(false)
      if (next.row && dialog.current && !dialog.current.open) dialog.current.showModal()
    }
    const linked = readSelection().row
    if (linked && dialog.current && !dialog.current.open) dialog.current.showModal()
    window.addEventListener('hashchange', syncSelection)
    return () => window.removeEventListener('hashchange', syncSelection)
  }, [])

  useEffect(() => {
    if (!to) return
    const hash = window.location.hash.split('?')[0]
    if (!hash?.endsWith('/history')) return
    const query = new URLSearchParams()
    if (selection.to || selection.row) query.set('to', to.id)
    if ((custom || releaseComparison) && from && query.has('to')) {
      query.set('compare', releaseComparison ? 'published' : 'custom'); query.set('from', from.id)
    }
    if (active && selection.row === active.id) query.set('change', active.id)
    window.history.replaceState(window.history.state, '', query.size ? `${hash}?${query}` : hash)
  }, [to, from, custom, releaseComparison, active, selection.row, selection.to])

  if (!to) return <div className="history-layout">
    <section className="onboarding-panel history-versions"><header><h2>Versions</h2><HistoryBadge>0 saved</HistoryBadge></header>
      <p>No saved versions yet.</p></section>
    <section className="onboarding-panel history-changes"><h2>Changes</h2><p>Save a version to start tracking changes.</p></section>
    {!drawer && <section className="onboarding-panel history-inspector"><h2>Change inspector</h2><p>Select a change to compare its values.</p></section>}
  </div>
  const pick = (next: Omit<typeof selection, 'row' | 'release'>) => {
    setSelection({ ...next, row: undefined, release: false })
    setFilter('all')
    setShowAffected(false)
    setShowChecks(false)
  }
  const onTo = (id: string) => pick({ from: from?.id, to: id, custom: selection.custom })

  const affected = <section className="history-affected">
    <header><h2>Affected</h2><HistoryBadge>{counts.affected}</HistoryBadge></header>
    {dependencies.length ? <>
      <p>Workspace items that reference any of the changed values.</p>
      <ul>{(showAffected ? dependencies : dependencies.slice(0, 3)).map(dependency =>
        <HistoryDependencyRow dependency={dependency} key={dependency.id} />)}</ul>
      {dependencies.length > 3 && <button className="history-text-button" type="button" onClick={() => setShowAffected(!showAffected)}>
        {showAffected ? 'Show fewer' : `Show all ${dependencies.length}`}
      </button>}
    </> : <p>No workspace items reference the changed values.</p>}
  </section>
  const inspector = <section className="onboarding-panel history-inspector">
    <header><h2>{active?.title ?? 'Change inspector'}</h2>
      {active && <HistoryBadge tone={active.kind}>{format[active.kind]}</HistoryBadge>}
      {drawer && <button className="onboarding-button" type="button" onClick={() => dialog.current?.close()}>Close</button>}
    </header>
    {active ? <>
      <p>{[active.group, active.context, changeVersions.get(active.id) ?? to.label].filter(Boolean).join(' · ')}</p>
      <HistoryValueCompare before={active.before} after={active.after} from={from?.label} to={to.label} />
      {active.secondary && <div><h3>{active.secondary.label}</h3>
        <HistoryValueCompare before={active.secondary.before} after={active.secondary.after} from={from?.label} to={to.label} />
      </div>}
      {checks.length > 0 && <div className="history-inspector-section"><h3>Checks</h3>
        <ul>{(showChecks ? checks : checks.slice(0, 3)).map(check => <ComplianceRow key={check.label} check={check.label}
          result={check.result} value={check.value} {...(check.criterion ? { criterion: check.criterion } : {})} size="compact" />)}</ul>
        {checks.length > 3 && <button className="history-text-button" type="button" onClick={() => setShowChecks(!showChecks)}>
          {showChecks ? 'Show fewer' : `Show all ${checks.length} checks`}</button>}
      </div>}
      {active.related && <div className="history-inspector-section"><h3>Used by</h3>
        {active.related.length ? <ul>{active.related.map(dependency => <li key={dependency.id}><a href={dependency.href}>{dependency.name}</a></li>)}</ul>
          : <p>No referenced workspace items.</p>}</div>}
      <div className="history-inspector-section"><h3>Version note</h3>
        <p>{to.status === 'Published' ? `Published ${to.date}. This version is read-only.`
          : to.status === 'Unsaved' ? 'This comparison includes your current working draft.'
          : to.status === 'Incomplete' ? 'This version has incomplete mappings.'
            : to.date ? `Saved ${to.date}.` : 'Saved version.'}</p></div>
      {(active.href || canRestore) && <div className="history-inspector-section history-actions">
        <h3>Actions</h3>
        {active.href && <a className="onboarding-button" href={active.href}>{active.openLabel ?? 'Open'}</a>}
        {canRestore && <button className="history-text-button" type="button" onClick={() => {
          dialog.current?.close()
          onRestore(active, from.id)
        }}>Restore {from.label} value</button>}
        {canRestore && <p>Restore loads this value into the working draft.</p>}
      </div>}
    </> : <p>Select a change to compare its values.</p>}
  </section>

  return <div className="history-layout">
    <section className="onboarding-panel history-versions">
      <header><h2>Versions</h2><HistoryBadge>{versions.filter(version => version.status !== 'Unsaved').length} saved</HistoryBadge></header>
      <ul>{versions.map(version => <HistoryTimelineItem key={version.id} version={version} onSelect={() => onTo(version.id)}
        compare={version.id === to.id ? 'to' : version.id === from?.id ? 'from' : undefined} />)}</ul>
      <p>{versionsDescription ?? 'Working changes compare with the latest saved version. Incomplete versions keep the same number until their mappings are complete.'}</p>
    </section>
    <section className="onboarding-panel history-changes">
      <header><h2>Changes</h2><HistoryBadge>{from ? `${from.label} → ${to.label}` : to.label}</HistoryBadge></header>
      <HistoryCompareBar versions={versions} from={from} to={to} custom={custom} onTo={onTo}
        releaseComparison={releaseComparison} onCompareReleases={publishedIds.length > 1 ? () => pick({ from: undefined, to: undefined, custom: false }) : undefined}
        onFrom={id => pick({ from: id, to: to.id, custom: true })}
        onMode={enabled => {
          const older = ids[ids.indexOf(to.id) + 1]
          const alternative = enabled ? older ?? ids[ids.indexOf(to.id) - 1] : undefined
          pick({ from: alternative, to: to.id, custom: enabled })
        }} />
      {onPublish && (to.status === 'Saved' || to.status === 'Incomplete') && <div className="history-version-actions">
        <button className="onboarding-button" type="button" aria-haspopup="dialog" onClick={() => onPublish(to.id, to.label)}>Publish {to.label}</button>
      </div>}
      {to.status === 'Incomplete' && <p>This version has incomplete semantic mappings.</p>}
      {to.status === 'Published' && Boolean(to.acknowledgedFailures) && <p>{to.acknowledgedFailures} WCAG AA contrast warnings recorded at publication.</p>}
      <dl className="history-counts">
        {(['added', 'changed', 'removed', 'affected'] as const).map(kind => <HistoryChangeCount key={kind} kind={kind} count={counts[kind]} />)}
      </dl>
      <div className="history-chips" role="group" aria-label="Filter changes">
        {filters.filter(key => from || key === 'all' || key === 'added').map(key => <OptionChip key={key} selected={key === filter}
          label={`${format[key]} ${key === 'all' ? changes.filter(change => !change.derived).length : counts[key]}`}
          onSelect={() => setFilter(key)} />)}
      </div>
      {groups.map(group => {
        const rows = visible.filter(change => change.group === group)
        return rows.length > 0 && <HistoryDiffGroup key={`${from?.id}:${to.id}:${group}`} name={group} rows={rows.length}
          derived={rows.every(change => change.derived)} reveal={selection.row ? rows.findIndex(row => row.id === selection.row) : -1}>
          {rows.map(change => <HistoryDiffRow key={change.id} change={change} selected={change.id === active?.id}
            revision={changeVersions.get(change.id) ?? to.label} onSelect={() => {
              setSelection({ ...selection, row: change.id })
              setShowChecks(false)
              if (drawer && !dialog.current?.open) dialog.current?.showModal()
            }} />)}
        </HistoryDiffGroup>
      })}
      {visible.length === 0 && <p>No matching changes.</p>}
      {onRestoreVersion && to.status !== 'Unsaved' && <button className="history-text-button" type="button"
        onClick={() => onRestoreVersion(to.id)}>Restore this version</button>}
      {affected}
    </section>
    {drawer ? <dialog ref={dialog} className="history-drawer" aria-label="Change inspector">{inspector}</dialog> : inspector}
  </div>
}
