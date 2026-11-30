import { colourVersionLabel } from './colour-history.ts'
import { publishedColourVersions } from './colour-publication.ts'
import { splitColours, type ColourHistory, type ColourWorkingDraft } from './colours.ts'
import type { WorkspaceDraft } from './first-time-setup.ts'
import { semanticColourEntries } from './semantic-colour-groups.ts'

export const coloursHistoryHref = '#foundations/colours/history'

type RecentVersion = {
  label: string; status: 'Unsaved' | 'Saved' | 'Incomplete' | 'Published'; at?: string; summary: string; href: string
}

function colourSummary(colours: ColourHistory['colours'], bindings?: ColourWorkingDraft['bindings']) {
  const { palettes, semantic } = splitColours(colours)
  const count = semanticColourEntries(semantic, colours, bindings ?? {}).size
  return `${palettes.length} ${palettes.length === 1 ? 'palette' : 'palettes'} · ${count} semantic ${count === 1 ? 'token' : 'tokens'}`
}

function historyHref(id: string) {
  return `${coloursHistoryHref}?${new URLSearchParams({ to: id })}`
}

export function recentWorkspaceVersions(workspace: WorkspaceDraft, draft: ColourWorkingDraft | undefined): RecentVersion[] {
  const entries = workspace.colourHistory ?? []
  const saved = entries.find(entry => !entry.publication)
  const published = publishedColourVersions(entries)[0]
  const firstSystem = workspace.firstSystemVersion
  const versions: RecentVersion[] = []
  if (draft) versions.push({ label: 'Colours', status: 'Unsaved', href: historyHref('workspace'),
    summary: colourSummary(draft.colours, draft.bindings) })

  function colourVersion(entry: ColourHistory, status: RecentVersion['status'], at: string): RecentVersion {
    return { label: `Colours · ${colourVersionLabel(entries.indexOf(entry), entries.length)}`, status, at,
      summary: colourSummary(entry.colours, entry.settings?.bindings), href: historyHref(entry.savedAt) }
  }

  const savedAt = saved?.updatedAt ?? saved?.savedAt
  if (firstSystem && (!savedAt || firstSystem.savedAt > savedAt)) {
    versions.push({ label: 'First system version', status: 'Saved', at: firstSystem.savedAt,
      summary: 'First saved workspace snapshot.', href: '#library/setup/firstVersion' })
  } else if (saved && savedAt) versions.push(colourVersion(saved, saved.incomplete ? 'Incomplete' : 'Saved', savedAt))

  if (published?.publication) versions.push(colourVersion(published, 'Published', published.publication.at))
  return versions
}
