import { buildContrastMatrix, isMatrixPair, matrixResult, matrixResults } from './contrast-matrix.ts'
import { splitColours, type ColourHistory } from './colours.ts'
import { changedDocSections, docRequirements, docSectionRequirement, docWrittenBlocks, type DocSectionId, type DocStarter } from './documentation.ts'
import type { ColourToken } from './foundations.ts'
import { semanticColourEntries, semanticColourGroups } from './semantic-colour-groups.ts'
import type { Project } from './project.ts'

export type HistoryChangeKind = 'added' | 'changed' | 'removed'
export type HistoryValue = { label: string; detail?: string | undefined; colour?: string | undefined }
export type HistoryCheck = { label: string; value: string; criterion?: string; result: 'pass' | 'fail' | 'pending' }
export type HistoryDependency = { id: string; name: string; kind: string; version: string; href: string }
export type HistoryChange = {
  id: string; group: string; title: string; kind: HistoryChangeKind
  before?: HistoryValue | undefined; after?: HistoryValue | undefined; secondary?: { label: string; before: HistoryValue | undefined; after: HistoryValue | undefined }
  context?: string; related?: readonly HistoryDependency[]; href?: string; openLabel?: string; derived?: boolean
  checks?: readonly HistoryCheck[]; restorable?: boolean
  token?: ColourToken; doc?: DocSectionId; setting?: { field: 'methods' | 'names' | 'groups'; key: string }
}

export const colourHistoryGroups = ['Primitive shades', 'Semantic colours', 'Documentation', 'Contrast pairs']
export const colourVersionLabel = (index: number, count: number) => `v1.${count - index - 1}`
const modes = ['light', 'dark'] as const
const path = (token: ColourToken) => token.slice('colour.'.length).replaceAll('.', '/')

export function compareHistoryPair(ids: readonly string[], from: string | undefined, to: string | undefined, custom: boolean) {
  const target = to ? ids.indexOf(to) : -1
  const fallback = ids[0] === 'workspace' && ids.length > 1 ? 1 : 0
  const toIndex = target < 0 ? fallback : target
  const fromIndex = custom && from ? ids.indexOf(from) : -1
  if (fromIndex < 0 || fromIndex === toIndex) return { from: ids[toIndex + 1], to: ids[toIndex] }
  return { from: ids[Math.max(fromIndex, toIndex)], to: ids[Math.min(fromIndex, toIndex)] }
}

function dependencies(project: Project, token: ColourToken): HistoryDependency[] {
  const affected = new Set(Object.values(project.versions).filter(version => version && Object.values(version.properties)
    .some(property => property.kind === 'colours' && property.token === token)).map(version => version!.id))
  const versions = Object.values(project.versions).filter(version => version !== undefined)
  for (const kind of ['pattern', 'layout'] as const) for (const version of versions) {
    if (version.kind === kind && version.regions.some(region => region.items.some(item => affected.has(item.versionId)))) affected.add(version.id)
  }
  const results = new Map<string, HistoryDependency>()
  for (const version of versions) {
    const entity = project.entities[version.entityId]
    if (!affected.has(version.id) || !entity) continue
    const previous = results.get(entity.id)
    if (previous && previous.version.localeCompare(version.number, 'en', { numeric: true }) >= 0) continue
    results.set(entity.id, { id: entity.id, name: entity.name, kind: entity.kind, version: version.number,
      href: `#${entity.kind}s/${encodeURIComponent(entity.id)}` })
  }
  return [...results.values()]
}

function contrastSnapshot(revision: ColourHistory | undefined, project: Project) {
  if (!revision) return new Map<string, { value: HistoryValue; check: HistoryCheck; foreground: ColourToken; background: ColourToken }>()
  const { colours, settings } = revision
  const bindings = settings?.bindings ?? {}
  const { semantic, palettes } = splitColours(colours)
  const data = semanticColourGroups(semanticColourEntries(semantic, colours, bindings), colours, bindings, settings?.groups ?? {}, project, palettes)
  const { pairs } = buildContrastMatrix(data, bindings, project, settings?.excludedPairs ?? [])
  return new Map([...pairs.values()].filter(isMatrixPair).flatMap(pair => modes.flatMap(mode => {
    const ratio = pair.ratios[mode]
    if (ratio === undefined) return []
    const label = `${path(pair.foreground)} on ${path(pair.background)} · ${mode === 'light' ? 'Light' : 'Dark'}`
    const result = matrixResult(pair, mode)
    const value = `${ratio.toFixed(2)}:1`
    const criterion = pair.exempt ? 'No minimum' : `${pair.threshold}:1 needed`
    const check: HistoryCheck = { label, value, criterion, result: pair.exempt ? 'pending' : result === 'fails' ? 'fail' : 'pass' }
    return [[label, { value: { label: matrixResults[result], detail: `${value} · ${criterion}` }, check,
      foreground: pair.foreground, background: pair.background }] as const]
  })))
}

const kindOf = (before: unknown, after: unknown): HistoryChangeKind => before === undefined ? 'added' : after === undefined ? 'removed' : 'changed'

export function compareColourHistory(before: ColourHistory | undefined, after: ColourHistory, project: Project, starter: DocStarter): HistoryChange[] {
  const previous = before?.colours ?? {}
  const next = after.colours
  const beforeBindings = before?.settings?.bindings ?? {}
  const afterBindings = after.settings?.bindings ?? {}
  const semantic = new Set([...splitColours(previous).semantic, ...splitColours(next).semantic].map(([token]) => token))
  const oldPairs = contrastSnapshot(before, project), newPairs = contrastSnapshot(after, project)
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)] as ColourToken[])
  const changes: HistoryChange[] = []
  for (const token of keys) {
    const was = previous[token], now = next[token]
    const oldMapping = beforeBindings[token], newMapping = afterBindings[token]
    const oldLocked = before?.settings?.locks.includes(token) ?? false, newLocked = after.settings?.locks.includes(token) ?? false
    const mappingChanged = JSON.stringify(oldMapping) !== JSON.stringify(newMapping)
    const isSemantic = semantic.has(token)
    const value = (revision: ColourHistory | undefined, mode: typeof modes[number]): HistoryValue | undefined => {
      const raw = revision?.colours[token]
      if (!revision || raw === undefined) return
      const mapping = revision.settings?.bindings[token]
      const shade = mapping?.[mode]
      const hex = shade ? revision.colours[shade] : mode === 'dark' ? mapping?.darkDirect : raw
      if (!isSemantic) return { label: raw, colour: raw, detail: revision.settings?.locks.includes(token) ? 'Locked' : undefined }
      return { label: shade ? path(shade) : mode === 'light' ? raw : hex ?? 'Unmapped', colour: hex, detail: shade ? hex ?? 'Missing shade' : undefined }
    }
    const light = [value(before, 'light'), value(after, 'light')] as const
    const dark = [value(before, 'dark'), value(after, 'dark')] as const
    const darkChanged = isSemantic && JSON.stringify(dark[0]) !== JSON.stringify(dark[1])
    const lightChanged = JSON.stringify(light[0]) !== JSON.stringify(light[1])
    const backgroundChanged = isSemantic && oldMapping?.background !== newMapping?.background
    if (!lightChanged && !darkChanged && !mappingChanged && oldLocked === newLocked) continue
    const checkedBackground = (background: ColourToken | undefined): HistoryValue => ({ label: background ? path(background) : 'Automatic' })
    const onlyBackground = backgroundChanged && !lightChanged && !darkChanged
    const useDark = darkChanged && !lightChanged && !backgroundChanged
    const main = onlyBackground ? [checkedBackground(oldMapping?.background), checkedBackground(newMapping?.background)] : useDark ? dark : light
    changes.push({ id: token, token, title: path(token), group: isSemantic ? 'Semantic colours' : 'Primitive shades', kind: kindOf(was, now),
      before: main[0], after: main[1],
      ...(isSemantic ? { context: [lightChanged && 'Light', darkChanged && 'Dark', backgroundChanged && 'Checked background'].filter(Boolean).join(' · ') } : {}),
      ...(darkChanged && !useDark ? { secondary: { label: 'Dark mode', before: dark[0], after: dark[1] } } : {}),
      ...(isSemantic ? { checks: [...newPairs.values()].filter(pair => pair.foreground === token || pair.background === token).map(pair => pair.check),
        restorable: mappingChanged || was !== undefined && (now === undefined || !oldMapping?.light && !newMapping?.light && was !== now) } : {}),
      related: dependencies(project, token),
      href: `#foundations/colours/${encodeURIComponent(token)}`,
      openLabel: isSemantic ? 'Open in Semantic tokens' : 'Open in Primitives',
    })
  }
  const settingsFields = { names: 'Palette name', methods: 'Ramp method', groups: 'Group name' } as const
  for (const field of ['names', 'methods', 'groups'] as const) {
    const oldSettings = before?.settings?.[field] ?? {}, newSettings = after.settings?.[field] ?? {}
    for (const key of new Set([...Object.keys(oldSettings), ...Object.keys(newSettings)])) {
      const old = oldSettings[key], next = newSettings[key]
      if (old === next) continue
      changes.push({ id: `${field}:${key}`, title: `${(field === 'groups' ? newSettings[key] ?? old : after.settings?.names[key]) ?? key} · ${settingsFields[field]}`,
        group: field === 'groups' ? 'Semantic colours' : 'Primitive shades', kind: kindOf(old, next), setting: { field, key },
        before: old === undefined ? undefined : { label: old }, after: next === undefined ? undefined : { label: next },
      })
    }
  }
  const oldDocs = before?.settings?.documentation, newDocs = after.settings?.documentation
  for (const section of changedDocSections(oldDocs, newDocs)) {
    const requirementChanged = docSectionRequirement(section.id, oldDocs) !== docSectionRequirement(section.id, newDocs)
    const text = (revision: ColourHistory | undefined) => {
      if (!revision) return
      const docs = revision.settings?.documentation ?? {}
      const written = [...docWrittenBlocks(section.id, docs, starter), ...(docs.generatedEdits?.[section.id] ?? [])]
        .map(block => `${block.label}\n${block.body}`).join('\n\n')
      const detail = [requirementChanged && docRequirements[docSectionRequirement(section.id, docs)],
        docs.reviewed?.[section.id] && 'Review recorded'].filter(Boolean).join(' · ')
      return written || detail ? { label: written || 'No written blocks', detail: detail || undefined } : undefined
    }
    const old = text(before), next = text(after)
    changes.push({ id: `docs:${section.id}`, doc: section.id, title: section.id === 'anatomy' ? 'Scale' : section.id === 'variants' ? 'Tokens & modes' : section.title,
      group: 'Documentation', kind: kindOf(old, next), before: old, after: next, href: `#foundations/colours/docs/${section.id}`,
      openLabel: 'Open Docs' })
  }
  for (const title of new Set([...oldPairs.keys(), ...newPairs.keys()])) {
    const old = oldPairs.get(title), next = newPairs.get(title)
    if (JSON.stringify(old?.value) === JSON.stringify(next?.value)) continue
    changes.push({ id: `contrast:${title}`, title, group: 'Contrast pairs', kind: kindOf(old, next), derived: true,
      before: old?.value, after: next?.value, ...(next ? { checks: [next.check] } : {}), href: '#foundations/colours/contrast',
      openLabel: 'Open Contrast Matrix' })
  }
  return changes
}

export function restoreColourHistorySetting<Value extends string>(
  current: Readonly<Partial<Record<string, Value>>>, historical: Readonly<Partial<Record<string, Value>>> | undefined, key: string,
) {
  const next = { ...current }
  const value = historical?.[key]
  if (value === undefined) delete next[key]
  else next[key] = value
  return next
}
