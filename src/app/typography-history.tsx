import { useMemo } from 'react'
import { colourVersionLabel, type HistoryChange } from '../domain/colour-history.ts'
import { changedDocSections, docRequirements, docSectionRequirement, restoreDocSection, type DocSectionId } from '../domain/documentation.ts'
import { typeCategory, typeStyleName, typographyRoles, type TypographyDesign, type TypographyRole, type TypographyVersion } from '../domain/typography.ts'
import { formatHistoryDate, type HistoryVersion } from './history-components.tsx'
import { VersionHistory } from './version-history.tsx'
import { typographyRoute } from './typography-docs.tsx'
import { typographyMetric } from './typography-styles.tsx'

const groups = ['Families and roles', 'Styles', 'Documentation'] as const

function typographyChanges(before: TypographyDesign | undefined, after: TypographyDesign) {
  const changes: HistoryChange[] = []
  function add<T>(kind: string, group: string, id: string, title: string, oldValue: T | undefined, newValue: T | undefined,
    label: (value: T, design: TypographyDesign) => string) {
    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) return
    changes.push({
      id: JSON.stringify([kind, id]), group, title, kind: oldValue === undefined ? 'added' : newValue === undefined ? 'removed' : 'changed',
      before: oldValue === undefined || !before ? undefined : { label: label(oldValue, before) },
      after: newValue === undefined ? undefined : { label: label(newValue, after) },
      href: kind === 'style' && after.styles[id] ? typographyRoute + '/styles/' + encodeURIComponent(id)
        : kind === 'doc' ? typographyRoute + '/docs/' + id : typographyRoute + '/styles',
      openLabel: kind === 'doc' ? 'Open in Docs' : 'Open in Styles',
    })
  }
  const oldFamilies = before?.settings.families ?? [], families = after.settings.families
  for (const name of new Set([...oldFamilies, ...families].map(item => item.name))) add('family', groups[0], name, name,
    oldFamilies.find(item => item.name === name), families.find(item => item.name === name),
    item => [item.kind, item.loaded?.length && item.loaded.join(', '), item.fallback].filter(Boolean).join(' · '))
  for (const role of typographyRoles) add('role', groups[0], role, role + ' role', before?.settings.roles[role], after.settings.roles[role], value => value)
  const oldCategories = before?.settings.categories ?? [], categories = after.settings.categories
  for (const id of new Set([...oldCategories, ...categories].map(item => item.id))) {
    const prior = oldCategories.find(item => item.id === id), current = categories.find(item => item.id === id)
    add('category', groups[1], id, current?.name ?? prior?.name ?? id, prior, current, item => item.name + ' · ' + item.role)
  }
  for (const id of new Set([...Object.keys(before?.styles ?? {}), ...Object.keys(after.styles)])) {
    const design = after.styles[id] ? after : before!
    const state = (entry: TypographyDesign | undefined) => entry?.styles[id] ? [
      { ...entry.styles[id], fontFamily: undefined }, entry.settings.styleSettings[id], typographyMetric(entry, id),
    ] : undefined
    add('style', groups[1], id, typeCategory(design, id).name + '/' + typeStyleName(design, id),
      state(before), state(after), (_value, entry) => typographyMetric(entry, id))
  }
  for (const section of changedDocSections(before?.settings.documentation, after.settings.documentation)) {
    function state(design: TypographyDesign | undefined) {
      if (!design) return
      const docs = design.settings.documentation
      return { blocks: [...(docs.written?.[section.id] ?? []), ...(docs.generatedEdits?.[section.id] ?? [])], review: docs.reviewed?.[section.id],
        requirement: docSectionRequirement(section.id, docs) }
    }
    add('doc', groups[2], section.id, section.title, state(before), state(after),
      ({ blocks, review, requirement }) => [docRequirements[requirement], review && 'Review recorded',
        blocks.map(block => block.label + '\n' + block.body).join('\n\n')].filter(Boolean).join(' · '))
  }
  return changes
}

export function restoreTypographyChange(design: TypographyDesign, source: TypographyDesign, change: HistoryChange) {
  const [kind, id] = JSON.parse(change.id) as [string, string]
  const settings = { ...design.settings }
  const styles = { ...design.styles }
  function restoreFamily(name: string | undefined) {
    const family = source.settings.families.find(item => item.name === name)
    if (family) settings.families = [...settings.families.filter(item => item.name !== name), family]
  }
  if (kind === 'family') {
    restoreFamily(id)
    for (const role of typographyRoles) if (source.settings.roles[role] === id) settings.roles = { ...settings.roles, [role]: id }
  } else if (kind === 'role') {
    const role = id as TypographyRole
    const family = source.settings.roles[role]
    restoreFamily(family)
    settings.roles = { ...settings.roles, ...(family && { [role]: family }) }
  } else if (kind === 'category' || kind === 'style') {
    const category = kind === 'category' ? source.settings.categories.find(item => item.id === id) : typeCategory(source, id)
    if (category) {
      settings.categories = settings.categories.some(item => item.id === category.id)
        ? settings.categories.map(item => item.id === category.id ? category : item) : [...settings.categories, category]
      if (!settings.roles[category.role] && source.settings.roles[category.role]) {
        restoreFamily(source.settings.roles[category.role])
        settings.roles = { ...settings.roles, [category.role]: source.settings.roles[category.role] }
      }
    }
    if (kind === 'style' && source.styles[id]) {
      const metadata = source.settings.styleSettings[id]
      restoreFamily(metadata?.family)
      styles[id] = source.styles[id]
      settings.styleSettings = { ...settings.styleSettings, [id]: metadata }
    }
  } else if (kind === 'doc') {
    settings.documentation = restoreDocSection(id as DocSectionId, settings.documentation, source.settings.documentation)
  }
  return { styles, settings }
}

export function TypographyHistory({ entries, draft, onPublish, onRestore }: {
  entries: readonly TypographyVersion[]; draft: TypographyDesign | undefined
  onPublish: (entry: TypographyVersion, label: string) => void
  onRestore: (design: TypographyDesign, change?: HistoryChange) => void
}) {
  const { versions, snapshots, getChanges, published } = useMemo(() => {
    const snapshots = new Map<string, TypographyDesign>(entries.map(item => [item.savedAt, item]))
    const published = entries.filter(item => item.publishedAt).sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).map(item => item.savedAt)
    const versions: HistoryVersion[] = entries.map((item, index) => ({
      id: item.savedAt, label: colourVersionLabel(index, entries.length), status: item.publishedAt ? 'Published' : 'Saved',
      date: formatHistoryDate(item.publishedAt ?? item.savedAt), current: published[0] === item.savedAt,
    }))
    if (draft) {
      versions.unshift({ id: 'workspace', label: 'Working draft', status: 'Unsaved' })
      snapshots.set('workspace', draft)
    }
    return { versions, snapshots, published, getChanges: (from: string | undefined, to: string) => {
      const target = snapshots.get(to)
      return target ? typographyChanges(from ? snapshots.get(from) : undefined, target) : []
    } }
  }, [entries, draft])
  return <VersionHistory versions={versions} groups={groups} preferDraft getChanges={getChanges} publishedIds={published}
    versionsDescription="The working draft compares with the latest saved version. A published version remains available in the Library."
    onPublish={(id, label) => { const entry = entries.find(item => item.savedAt === id); if (entry) onPublish(entry, label) }}
    onRestore={(change, id) => { const source = snapshots.get(id); if (source) onRestore(source, change) }}
    onRestoreVersion={id => { const source = snapshots.get(id); if (source) onRestore(source) }} />
}
