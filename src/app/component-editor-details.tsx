import type { Ref } from 'react'
import { componentCellKey, componentCells, componentCellLabel, openComponent, type ComponentCheck, type ComponentCell,
  selectedComponentVersion } from '../domain/component-editor.ts'
import { changedDocSections, type DocStarter, type Documentation } from '../domain/documentation.ts'
import type { HistoryChange } from '../domain/colour-history.ts'
import type { ComponentVersion } from '../domain/project.ts'
import { DocsTemplate, type DocsDownload } from './docs-template.tsx'
import { docDataTable } from './doc-generated-content.tsx'
import { ComponentSpecimen, EditorPanel, type FoundationRelease } from './component-editor-controls.tsx'
import { tokenPath } from './token-mapping-row.tsx'

export const manualChecks = ['VoiceOver + Safari', 'NVDA + Firefox', 'Keyboard only', '200% zoom and reflow']

function documentationBlocks(title: string, body: string) {
  return [{ id: 'intro', label: title, body }]
}

export function ComponentDocs({ name, version, route, section, release, checks, downloadRef, onChange }: {
  name: string; version: ComponentVersion; route: string; section: string | undefined; release: FoundationRelease
  checks: ReadonlyMap<string, readonly ComponentCheck[]>; downloadRef: Ref<DocsDownload>; onChange?: (docs: Documentation) => void
}) {
  const settings = openComponent(version)
  const cells = componentCells(settings)
  const base = cells[0]!
  const baseVersion = selectedComponentVersion(version, base)
  const starter: DocStarter = {
    overview: documentationBlocks('Purpose', version.contract.intendedUse || 'Describe the interaction or content this component supports.'),
    usage: documentationBlocks('Usage', version.contract.behaviour.join('\n\n') || 'Choose an available variant and state for the intended interaction.'),
    examples: documentationBlocks('Examples', 'Use this component for its documented role and check it with representative content.'),
    content: documentationBlocks('Content', 'Use labels that describe the action or content in context.'),
    accessibility: documentationBlocks('Accessibility notes', version.contract.accessibility.join('\n\n') ||
      'Check keyboard operation, focus order, visible state changes and the accessible name in the receiving system.'),
    related: documentationBlocks('Related components', 'List components that can be used alongside this one, and explain how their roles differ.'),
  }
  const parts = openComponent(baseVersion).parts.filter(part => part.status !== 'na')
  const findings = cells.flatMap(cell => (checks.get(componentCellKey(cell)) ?? []).filter(check => check.result !== 'pass')
    .map(check => [componentCellLabel(cell), check.label, check.result, check.value]))
  return <DocsTemplate component name={name} route={route + '/docs'} section={section}
    docs={settings.documentation ?? {}} starter={starter} {...(onChange ? { onChange } : {})} downloadRef={downloadRef} historyHref={route + '/history'}
    content={{
      anatomy: { specimen: <div className="component-doc-specimen"><ComponentSpecimen version={version} cell={base} release={release} mode="light" /></div>,
        reviewKey: JSON.stringify([parts, baseVersion.properties]), generated: [{ id: 'bindings', label: 'Part bindings', source: 'Component anatomy', reference: true,
          ...docDataTable(['Part', 'Bindings'], parts.map(part => [part.label, part.properties
            .flatMap(id => { const value = baseVersion.properties[id]; return value ? [id + ': ' + (value.kind === 'text' ? value.value : tokenPath(value.token))] : [] })
            .join(' · ') || 'None']), 'No parts are provided.') }] },
      variants: { title: 'Variants & states', generated: [{ id: 'cells', label: 'Variant matrix', source: 'Component configuration', reference: true,
        ...docDataTable(['Variant', 'Size', 'State', 'Label'], cells.map(cell => {
          const selection = selectedComponentVersion(version, cell)
          const label = selection.properties[selection.structure.content ?? '']
          return [cell.variant, cell.size, cell.state, label?.kind === 'text' ? label.value : '—']
        }), 'No variants are defined.') }] },
      accessibility: { generatedAfterIntro: true, reviewKey: JSON.stringify(findings),
        generated: [{ id: 'checks', label: 'Accessibility findings', source: 'Component checks', reference: true,
          ...docDataTable(['Cell', 'Check', 'Result', 'Value'], findings, 'No outstanding measured findings.') }] },
    }} />
}

export function ComponentManualChecks({ version, onRecord }: {
  version: ComponentVersion; onRecord?: (name: string, result: 'pass' | 'fail') => void
}) {
  const manual = openComponent(version).manual ?? {}
  return <EditorPanel title="Manual checks" badge={Object.keys(manual).length + ' of ' + manualChecks.length}>
    <ul className="component-manual">{manualChecks.map(name => {
      const check = manual[name]
      return <li key={name}><strong>{name}</strong><small>{check ? `${check.result === 'pass' ? 'Pass' : 'Fail'} · ${check.by} · ${new Date(check.at).toLocaleDateString()}` : 'Not run'}</small>
        {onRecord && <div><button type="button" className="history-text-button" onClick={() => onRecord(name, 'pass')}>Pass</button>
          <button type="button" className="history-text-button" onClick={() => onRecord(name, 'fail')}>Fail</button></div>}</li>
    })}</ul>
  </EditorPanel>
}

export function componentHistoryChanges(before: ComponentVersion | undefined, after: ComponentVersion, route: string): HistoryChange[] {
  const settings = openComponent(after)
  const old = before && openComponent(before)
  const changes: HistoryChange[] = []
  function add(group: string, key: string, title: string, a: unknown, b: unknown, href: string) {
    if (JSON.stringify(a) === JSON.stringify(b)) return
    const value = (entry: unknown) => entry === undefined ? undefined : { label: typeof entry === 'string' ? entry : JSON.stringify(entry, null, 2) }
    changes.push({ id: group + ':' + key, title, group, href, before: value(a), after: value(b),
      kind: a === undefined ? 'added' : b === undefined ? 'removed' : 'changed' })
  }
  for (const key of new Set([...Object.keys(before?.properties ?? {}), ...Object.keys(after.properties)])) {
    const describe = (version?: ComponentVersion) => {
      const value = version?.properties[key]
      return value?.kind === 'text' ? value.value : value && tokenPath(value.token)
    }
    add('Bindings', key, key, describe(before), describe(after), route + '/editor')
  }
  for (const key of ['type', 'variants', 'sizes', 'states', 'parts', 'custom', 'iconPosition'] as const) {
    add('Component', key, key, old?.[key], settings[key], route + '/editor')
  }
  add('Component', 'persistentActive', 'Persistent active variants', old?.persistentActive, settings.persistentActive, route + '/editor')
  const comparisonCells = new Map([...componentCells(settings), ...(old ? componentCells(old) : [])].map(cell => [componentCellKey(cell), cell]))
  for (const [key, cell] of comparisonCells) {
    add('Bindings', key, componentCellLabel(cell), old?.cells[key], settings.cells[key], route + '/editor')
    add('Component', key, componentCellLabel(cell), old?.cellDetails?.[key], settings.cellDetails?.[key], route + '/editor')
  }
  for (const section of changedDocSections(old?.documentation, settings.documentation)) {
    const snapshot = (docs?: Documentation) => ({
      fields: docs?.written?.[section.id], generated: docs?.generatedEdits?.[section.id],
      requirement: docs?.requirements?.[section.id], reviewed: docs?.reviewed?.[section.id],
    })
    add('Documentation', section.id, section.title, snapshot(old?.documentation), snapshot(settings.documentation), route + '/docs/' + section.id)
  }
  add('Accessibility', 'manual', 'Manual checks', old?.manual, settings.manual, route + '/accessibility')
  add('Accessibility', 'accepted', 'Accepted warnings', old?.accepted, settings.accepted, route + '/accessibility')
  return changes
}
