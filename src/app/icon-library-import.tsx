import { useState, type ReactNode } from 'react'
import { defaultIconDetails, iconDrawingRules, iconNamePattern, normaliseIconName, type IconDetails, type IconRules } from '../domain/icon-library.ts'
import { foundationTokenLabel, foundationTokenNamespace } from '../domain/catalogue.ts'
import { readJsonTokenFile, reconcileJsonTokenFiles } from '../domain/workspace-import.ts'
import { TextInput, SelectInput } from './form-fields.tsx'
import { iconCategories } from '../domain/icon-library.ts'
import { IconChecks, IconDrawingOverrides, IconGlyph, IconPanel } from './icon-library-components.tsx'
import { fixIcon, inspectIcon, safeIcon } from './icon-svg.ts'

export type IconImportCandidate = {
  id: string; file: string; original: string; svg: string; name: string; details: IconDetails; fixed?: boolean
}

export async function readIconFiles(files: readonly File[]) {
  const candidate = (file: string, name: string, original: string): IconImportCandidate =>
    ({ id: crypto.randomUUID(), file, original, svg: safeIcon(original) ?? original, name, details: defaultIconDetails(name) })
  const results = await Promise.allSettled(files.map(async file => {
    if (/\.json$/i.test(file.name)) {
      const json = await readJsonTokenFile(file)
      if (!Object.keys(json.result.foundations.icons ?? {}).length) throw new Error('This JSON contains no SVG icon tokens.')
      return { json: { ...json, mode: 'shared' as const } }
    }
    if (!/\.svg$/i.test(file.name)) throw new Error('Choose an SVG or JSON file.')
    const original = file.size <= 1024 * 1024 ? await file.text() : ''
    return { icons: [candidate(file.name, file.name.replace(/\.svg$/i, ''), original)] }
  }))
  const jsonFiles = results.flatMap(result => result.status === 'fulfilled' && result.value.json ? [result.value.json] : [])
  const reviewed = reconcileJsonTokenFiles(jsonFiles)
  const icons = results.flatMap(result => result.status === 'fulfilled' ? result.value.icons ?? [] : [])
  for (const [key, svg] of Object.entries(reviewed.foundations.icons ?? {})) {
    if (!svg) continue
    const name = normaliseIconName(foundationTokenLabel('icons', key))
    icons.push(candidate(name || key, name, svg))
  }
  const notices = results.flatMap((result, index) => result.status === 'rejected'
    ? [`${files[index]!.name}: ${result.reason instanceof Error ? result.reason.message : 'Could not read this file.'}`] : [])
  notices.push(...reviewed.conflicts.filter(({ token }) => foundationTokenNamespace(token).kind === 'icons')
    .map(({ token, files }) => `${foundationTokenLabel('icons', token)} has different SVGs in ${files.join(', ')}.`))
  if (reviewed.skipped) notices.push(`${reviewed.skipped} unrecognised JSON entries skipped.`)
  return { icons, notices }
}

export function IconImportReview({ files, selected, existing, rules, onSelect, onFiles, onAccept, onCancel, children }: {
  files: readonly IconImportCandidate[]; selected: IconImportCandidate; existing: Readonly<Record<string, unknown>>; rules: IconRules
  onSelect: (id: string) => void; onFiles: (files: readonly IconImportCandidate[]) => void
  onAccept: (files: readonly IconImportCandidate[]) => void; onCancel: () => void; children: ReactNode
}) {
  const [showOriginal, setShowOriginal] = useState(false)
  const checked = files.map(file => {
    const checks = inspectIcon(file.svg, file.name, iconDrawingRules(rules, file.details)).checks
    const failures = checks.filter(check => check.result === 'fail')
    const conflict = Object.hasOwn(existing, file.name) || files.some(candidate => candidate !== file && candidate.name === file.name)
    const ready = !conflict && iconNamePattern.test(file.name) && Boolean(safeIcon(file.svg))
    const fixable = !conflict && checks.some(check => check.fix) && !failures.some(check => !check.fix)
    const status = !ready ? 'Review before adding' : checks.some(check => check.result === 'fail' || check.result === 'warning')
      ? 'Can add with issues' : 'Ready'
    return { file, checks, conflict, fixable, ready, status }
  })
  const current = checked.find(item => item.file.id === selected.id)!
  const available = checked.filter(item => item.ready).map(item => item.file)
  const change = (next: IconImportCandidate) => onFiles(files.map(file => file.id === next.id ? next : file))
  const apply = (file: IconImportCandidate) => {
    const svg = fixIcon(file.svg, iconDrawingRules(rules, file.details))
    return svg ? { ...file, name: normaliseIconName(file.name) || file.name, svg, fixed: true } : file
  }
  return <>
    <IconPanel title="Add icons" badge={files.length + ' checked'}>
    <section className="icon-issues" aria-label="SVG import review">
      <h3>{files.length} {files.length === 1 ? 'file' : 'files'} checked</h3>
      <p>Review the files before adding them. Fixes apply to the workspace copy.</p>
      {checked.map(({ file, status }) => <button type="button" key={file.id} className="icon-import-row"
        aria-pressed={file.id === selected.id} onClick={() => { onSelect(file.id); setShowOriginal(false) }}>
        <strong>{file.file}</strong><span>{status}</span>
      </button>)}
      <div className="icon-button-row">
        <button type="button" className="onboarding-button" onClick={onCancel}>Cancel import</button>
        <button type="button" className="onboarding-button" data-primary="true" disabled={!available.length} onClick={() => onAccept(available)}>
          Add {available.length} {available.length === 1 ? 'icon' : 'icons'}
        </button>
      </div>
    </section>{children}
    </IconPanel>
    <IconPanel title={selected.file} badge={current.status}>
      <h3>What we found</h3>
      {safeIcon(showOriginal ? selected.original : selected.svg) && <IconGlyph svg={showOriginal ? selected.original : selected.svg} size={48} />}
      <IconChecks checks={current.checks} />
      {current.conflict && <p role="alert">This name is already used. Enter a different name before adding the icon.</p>}
      {current.fixable && <button type="button" className="onboarding-button" onClick={() => {
        change(apply(selected)); setShowOriginal(false)
      }}>Apply fixes to this icon</button>}
      {selected.fixed && <div className="icon-button-row">
        <button type="button" className="onboarding-button" onClick={() => setShowOriginal(!showOriginal)}>{showOriginal ? 'See fixed' : 'See original'}</button>
        <button type="button" className="onboarding-button" onClick={() => {
          change({ ...selected, name: selected.file.replace(/\.svg$/i, ''), svg: safeIcon(selected.original) ?? selected.original, fixed: false })
          setShowOriginal(false)
        }}>Undo fixes</button>
      </div>}
      <TextInput label="Icon name" value={selected.name} error={undefined} onChange={event => change({ ...selected, name: event.currentTarget.value })} />
      <IconDrawingOverrides name={selected.name || selected.file} rules={rules} details={selected.details}
        onChange={details => change({ ...selected, details })} />
      <SelectInput label="Category" value={selected.details.category} onChange={event => change({ ...selected,
        details: { ...selected.details, category: event.currentTarget.value as IconDetails['category'] } })}>
        {iconCategories.map(category => <option key={category}>{category}</option>)}
      </SelectInput>
      <TextInput label="Tags" helper="Separate tags with commas." defaultValue={selected.details.tags.join(', ')} key={selected.id}
        error={undefined} onBlur={event => change({ ...selected, details: { ...selected.details,
          tags: [...new Set(event.currentTarget.value.split(',').map(tag => tag.trim()).filter(Boolean))] } })} />
    </IconPanel>
  </>
}
