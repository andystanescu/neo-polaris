import { useMemo } from 'react'
import { colourHistoryGroups, compareColourHistory, type HistoryChange } from '../domain/colour-history.ts'
import type { ColourHistory, ColourWorkingDraft } from '../domain/colours.ts'
import { publishedColourVersions } from '../domain/colour-publication.ts'
import type { Project } from '../domain/project.ts'
import { colourDocStarter } from './colours-docs.tsx'
import type { HistoryVersion } from './history-components.tsx'
import { VersionHistory } from './version-history.tsx'

export function ColourVersionHistory({ entries, draft, project, onRestoreChange, onRestoreVersion, onPublish }: {
  entries: readonly ColourHistory[]; draft: ColourWorkingDraft | undefined; project: Project
  onRestoreChange: (change: HistoryChange, revision: ColourHistory) => void
  onRestoreVersion: (revision: ColourHistory) => void
  onPublish: (id: string, label: string) => void
}) {
  const { snapshots, versions, getChanges, publishedIds } = useMemo(() => {
    const snapshots = new Map(entries.map(entry => [entry.savedAt, entry]))
    const publishedIds = publishedColourVersions(entries).map(entry => entry.savedAt)
    const versions: HistoryVersion[] = entries.map((entry, index) => ({
      id: entry.savedAt, label: `v1.${entries.length - index - 1}`,
      status: entry.publication ? 'Published' : entry.incomplete ? 'Incomplete' : 'Saved',
      date: new Date(entry.publication?.at ?? entry.updatedAt ?? entry.savedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
      current: entry.savedAt === publishedIds[0], acknowledgedFailures: entry.publication?.acknowledgedFailures ?? 0,
    }))
    if (draft) {
      snapshots.set('workspace', { savedAt: 'workspace', colours: draft.colours, settings: draft })
      versions.unshift({ id: 'workspace', label: 'Working draft', status: 'Unsaved' })
    }
    const getChanges = (from: string | undefined, to: string) => {
      const target = snapshots.get(to)
      return target ? compareColourHistory(from ? snapshots.get(from) : undefined, target, project, colourDocStarter) : []
    }
    return { snapshots, versions, getChanges, publishedIds }
  }, [entries, draft, project])

  return <VersionHistory versions={versions} groups={colourHistoryGroups} getChanges={getChanges} publishedIds={publishedIds} onPublish={onPublish}
    onRestore={(change, id) => {
      const revision = snapshots.get(id)
      if (revision) onRestoreChange(change, revision)
    }} onRestoreVersion={id => {
      const revision = snapshots.get(id)
      if (revision) onRestoreVersion(revision)
    }} />
}
