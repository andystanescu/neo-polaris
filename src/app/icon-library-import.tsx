import { useState, type ReactNode } from 'react'
import { defaultIconDetails, normaliseIconName, type IconDetails, type IconRules } from '../domain/icon-library.ts'
import { TextInput, SelectInput } from './form-fields.tsx'
import { iconCategories } from '../domain/icon-library.ts'
import { IconChecks, IconGlyph, IconPanel } from './icon-library-components.tsx'
import { fixIcon, inspectIcon, safeIcon } from './icon-svg.ts'

export type IconImportCandidate = {
  id: string; file: string; original: string; svg: string; name: string; details: IconDetails; fixed?: boolean
}

export async function readIconFiles(files: readonly File[]) {
  return Promise.all(files.map(async (file): Promise<IconImportCandidate> => {
    const name = file.name.replace(/\.svg$/i, '')
    let original = ''
    try { if (file.size <= 1024 * 1024) original = await file.text() } catch { /* Checks report the unreadable file. */ }
    return { id: crypto.randomUUID(), file: file.name, original, svg: safeIcon(original) ?? original, name, details: defaultIconDetails(name) }
  }))
}

export function IconImportReview({ files, selected, existing, rules, onSelect, onFiles, onAccept, onCancel, children }: {
  files: readonly IconImportCandidate[]; selected: IconImportCandidate; existing: Readonly<Record<string, unknown>>; rules: IconRules
  onSelect: (id: string) => void; onFiles: (files: readonly IconImportCandidate[]) => void
  onAccept: (files: readonly IconImportCandidate[]) => void; onCancel: () => void; children: ReactNode
}) {
  const [showOriginal, setShowOriginal] = useState(false)
  const checked = files.map(file => {
    const checks = inspectIcon(file.svg, file.name, rules).checks
    const conflict = Object.hasOwn(existing, file.name) || files.some(candidate => candidate !== file && candidate.name === file.name)
    const blocked = conflict || checks.some(check => check.result === 'fail' && !check.fix)
    const remaining = checks.filter(check => check.fix).length
    const ready = !blocked && !checks.some(check => check.result === 'fail') && Boolean(safeIcon(file.svg))
    return { file, checks, remaining, conflict, blocked, ready }
  })
  const current = checked.find(item => item.file.id === selected.id)!
  const available = checked.filter(item => item.ready).map(item => item.file)
  const change = (next: IconImportCandidate) => onFiles(files.map(file => file.id === next.id ? next : file))
  const apply = (file: IconImportCandidate) => {
    const svg = fixIcon(file.svg, rules)
    return svg ? { ...file, name: normaliseIconName(file.name) || file.name, svg, fixed: true } : file
  }
  return <>
    <IconPanel title="Add icons" badge={files.length + ' checked'}>
    <section className="icon-issues" aria-label="SVG import review">
      <h3>{files.length} {files.length === 1 ? 'file' : 'files'} checked</h3>
      <p>Review the files before adding them. Fixes apply to the workspace copy.</p>
      {checked.map(({ file, blocked, remaining, ready }) => <button type="button" key={file.id} className="icon-import-row"
        aria-pressed={file.id === selected.id} onClick={() => { onSelect(file.id); setShowOriginal(false) }}>
        <strong>{file.file}</strong><span>{blocked ? 'Can’t add' : remaining ? remaining + ' to fix' : ready ? 'Ready' : 'Check file'}</span>
      </button>)}
      <div className="icon-button-row">
        <button type="button" className="onboarding-button" onClick={onCancel}>Cancel import</button>
        {checked.some(item => item.remaining && !item.blocked) && <button type="button" className="onboarding-button"
          onClick={() => { onFiles(checked.map(item => item.remaining && !item.blocked ? apply(item.file) : item.file)); setShowOriginal(false) }}>Fix all for me</button>}
        <button type="button" className="onboarding-button" data-primary="true" disabled={!available.length} onClick={() => onAccept(available)}>
          Add {available.length} {available.length === 1 ? 'icon' : 'icons'}
        </button>
      </div>
    </section>{children}
    </IconPanel>
    <IconPanel title={selected.file} badge={current.blocked ? 'Can’t add' : current.remaining ? current.remaining + ' to fix' : 'Ready'}>
      <h3>What we found</h3>
      {safeIcon(showOriginal ? selected.original : selected.svg) && <IconGlyph svg={showOriginal ? selected.original : selected.svg} size={48} />}
      <IconChecks checks={current.checks} />
      {current.conflict && <p role="alert">This name is already used. Enter a different name before adding the icon.</p>}
      {current.remaining > 0 && !current.blocked && <button type="button" className="onboarding-button" onClick={() => {
        change(apply(selected)); setShowOriginal(false)
      }}>Apply {current.remaining} {current.remaining === 1 ? 'fix' : 'fixes'}</button>}
      {selected.fixed && <div className="icon-button-row">
        <button type="button" className="onboarding-button" onClick={() => setShowOriginal(!showOriginal)}>{showOriginal ? 'See fixed' : 'See original'}</button>
        <button type="button" className="onboarding-button" onClick={() => {
          change({ ...selected, name: selected.file.replace(/\.svg$/i, ''), svg: safeIcon(selected.original) ?? selected.original, fixed: false })
          setShowOriginal(false)
        }}>Undo fixes</button>
      </div>}
      <TextInput label="Icon name" value={selected.name} error={undefined} onChange={event => change({ ...selected, name: event.currentTarget.value })} />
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
