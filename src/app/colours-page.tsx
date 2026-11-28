import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { contrastRatio, displayPalette, generateRamp, shadeSteps, splitColours, type Colours, type Shade } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { ColourRamp } from './colour-ramp.tsx'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { PaletteListItem } from './palette-list-item.tsx'
import { TextInput } from './form-fields.tsx'
import discard from './assets/icon-trash.svg'
import exportIcon from './assets/icon-export.svg'
import plus from './assets/icon-plus.svg'
import './colours-page.css'

const route = '#foundations/colours'
const panelId = 'colours-panel'
const tabs = [
  { id: 'primitives', label: 'Primitives' }, { id: 'semantic', label: 'Semantic' },
  { id: 'contrast', label: 'Contrast Matrix' }, { id: 'docs', label: 'Docs' }, { id: 'history', label: 'History' },
].map(tab => ({ ...tab, href: route + '/' + tab.id }))

function exportColours(colours: Colours) {
  const source = 'export const colours = ' + JSON.stringify(colours, null, 2) + ' as const\n'
  const url = URL.createObjectURL(new Blob([source], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'polaris-colours.ts'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function PaletteEditor({ colours, saved, target, locks, onChange }: {
  colours: Colours; saved: Colours; target: string | undefined; locks: ReadonlySet<ColourToken>
  onChange: (colours: Colours, locks: ReadonlySet<ColourToken>) => void
}) {
  const { palettes } = splitColours(colours)
  const [selected, setSelected] = useState(palettes.find(entry => shadeSteps.some(shade => encodeURIComponent(`colour.${entry.id}.${shade}`) === target))?.id ?? palettes[0]?.id)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const items = useRef(new Map<string, HTMLLIElement>())
  const palette = palettes.find(entry => entry.id === selected) ?? palettes[0]

  function addPalette(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const id = String(data.get('name')).trim().toLowerCase().replace(/\s+/g, '-')
    if (!id || palettes.some(entry => entry.id === id)) {
      setError('Enter a unique palette name.')
      return
    }
    updateRamp(id, String(data.get('base')))
    setSelected(id)
    setAdding(false)
  }

  function updateRamp(id: string, base: string) {
    const next = { ...colours }
    const nextLocks = new Set(locks)
    const existing = palettes.find(entry => entry.id === id)
    for (const shade of shadeSteps) {
      const token: ColourToken = `colour.${id}.${shade}`
      if (shade !== 500 && existing?.shades[shade] && !existing.shades[500]) nextLocks.add(token)
    }
    const ramp = generateRamp(base)
    for (const shade of shadeSteps) {
      const token: ColourToken = `colour.${id}.${shade}`
      if (!nextLocks.has(token)) next[token] = ramp[shade]
    }
    onChange(next, nextLocks)
  }

  function editShade(shade: Shade, hex?: string) {
    if (!palette) return
    const token: ColourToken = `colour.${palette.id}.${shade}`
    const nextLocks = new Set(locks)
    if (hex) {
      nextLocks.add(token)
      onChange({ ...colours, [token]: hex }, nextLocks)
    } else if (palette.shades[500]) {
      nextLocks.delete(token)
      onChange({ ...colours, [token]: generateRamp(palette.shades[500])[shade] }, nextLocks)
    }
  }

  return <div className="colours-layout">
    <section className="onboarding-panel palettes-panel" aria-labelledby="palettes-heading">
      <h2 id="palettes-heading">Palettes</h2>
      {palettes.length ? <ul className="palette-list" role="listbox" aria-labelledby="palettes-heading"
        onKeyDown={event => {
          const index = palettes.findIndex(entry => entry.id === palette?.id)
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? palettes.length - 1
            : event.key === 'ArrowUp' ? Math.max(0, index - 1)
            : event.key === 'ArrowDown' ? Math.min(palettes.length - 1, index + 1) : undefined
          if (next === undefined) return
          event.preventDefault()
          const id = palettes[next]!.id
          setSelected(id)
          items.current.get(id)?.focus()
        }}>
        {palettes.map(entry => <PaletteListItem key={entry.id} palette={entry} selected={palette?.id === entry.id}
          focused={palette?.id === entry.id} edited={shadeSteps.some(shade => entry.shades[shade] !== saved[`colour.${entry.id}.${shade}`])}
          onSelect={() => { setSelected(entry.id); items.current.get(entry.id)?.focus() }}
          itemRef={element => { if (element) items.current.set(entry.id, element); else items.current.delete(entry.id) }} />)}
      </ul> : <p>No primitive palettes yet.</p>}
      <button className="onboarding-button" type="button" aria-expanded={adding} onClick={() => { setAdding(!adding); setError('') }}>
        <img src={plus} alt="" width="18" height="18" />Add palette</button>
      {adding && <form className="palette-form" onSubmit={addPalette}>
        <TextInput label="Palette name" name="name" required error={error || undefined} autoFocus />
        <TextInput label="Base colour · 500" name="base" type="color" defaultValue="#f97316" error={undefined} />
        <button className="onboarding-button" type="submit">Create palette</button>
      </form>}
    </section>
    {palette && <section className="onboarding-panel palette-editor" aria-labelledby="palette-editor-heading" key={palette.id}>
      <h2 id="palette-editor-heading">{displayPalette(palette.id)}</h2>
      <form key={palette.shades[500]} className="palette-form" onSubmit={event => {
        event.preventDefault()
        updateRamp(palette.id, String(new FormData(event.currentTarget).get('base')))
      }}>
        <TextInput label="Base colour · 500" name="base" defaultValue={palette.shades[500] ?? ''} required
          pattern="#[0-9a-fA-F]{6}" placeholder="#F97316" helper="Enter a six-digit hex colour." error={undefined} />
        <button className="onboarding-button" type="submit">Generate ramp</button>
      </form>
      <ColourRamp key={palette.id} palette={palette} locks={locks} target={target}
        onEdit={editShade} onUnlock={shade => editShade(shade)} />
    </section>}
  </div>
}

export function ColoursPage({ workspace, view, titleRef, onSave }: {
  workspace: WorkspaceDraft; view: string | undefined; titleRef: Ref<HTMLHeadingElement>; onSave: (workspace: WorkspaceDraft) => void
}) {
  const saved = workspace.project.foundations.colours
  const [draft, setDraft] = useState<{ colours: Colours; locks: ReadonlySet<ColourToken> }>()
  const [justSaved, setJustSaved] = useState(false)
  const colours = draft?.colours ?? saved
  const locks = draft?.locks ?? new Set(workspace.colourLocks)
  const { semantic, palettes } = splitColours(colours)
  const active = tabs.find(tab => tab.id === view)?.id ?? (semantic.some(([key]) => encodeURIComponent(key) === view) ? 'semantic' : 'primitives')
  useEffect(() => {
    if (!justSaved) return
    const timer = window.setTimeout(() => setJustSaved(false), 5000)
    return () => window.clearTimeout(timer)
  }, [justSaved])
  function save() {
    if (!draft) return
    onSave({ ...workspace, project: { ...workspace.project, foundations: { ...workspace.project.foundations, colours: draft.colours } },
      colourLocks: [...draft.locks],
      colourHistory: [{ savedAt: new Date().toISOString(), colours: draft.colours }, ...(workspace.colourHistory ?? [])] })
    setDraft(undefined)
    setJustSaved(true)
  }
  return <>
    <PageHeader title="Colours" id="workspace-home" titleRef={titleRef} ancestors={[{ label: 'Foundations', href: '#foundations' }]}
      description="Set the 500 of each palette. Polaris generates 50–950 and lets you review contrast before you save."
      status={draft ? <SaveStatus state="unsaved" /> : justSaved ? <SaveStatus state="saved" /> : undefined}
      primary={{ label: 'Save', onClick: save, disabled: !draft, disabledReason: 'No unsaved changes to save.' }}
      tertiaryActions={[
        { label: 'Discard', icon: discard, iconOnly: true, disabled: !draft, disabledReason: 'No unsaved changes to discard.', onClick: () => { setDraft(undefined); setJustSaved(false) } },
        { label: 'Export React', icon: exportIcon, iconOnly: true, disabled: !Object.keys(saved).length, disabledReason: 'Save at least one colour before exporting.', onClick: () => exportColours(saved) },
      ]}
      tabs={{ items: tabs, active, panelId, label: 'Colour views' }} />
    <div id={panelId} role="tabpanel" aria-labelledby={panelId + '-' + active} tabIndex={0}>
      {active === 'primitives' && <PaletteEditor key={view && !tabs.some(tab => tab.id === view) ? view : 'primitives'} target={view} colours={colours} saved={saved} locks={locks} onChange={(colours, locks) => setDraft({ colours, locks })} />}
      {active === 'semantic' && <section className="onboarding-panel"><h2>Semantic colours</h2>
        {semantic.length ? <dl className="workspace-tokens">{semantic.map(([key, value]) => <div key={key} data-search-target={encodeURIComponent(key)} tabIndex={-1}>
          <dt>{key}</dt><dd><input aria-label={key} type="color" value={/^#[\da-f]{6}$/i.test(value) ? value : '#000000'}
            onChange={event => setDraft({ colours: { ...colours, [key]: event.currentTarget.value }, locks })} /> <code>{value}</code></dd></div>)}</dl>
          : <p>No semantic colours yet.</p>}</section>}
      {active === 'contrast' && <section className="onboarding-panel"><h2>Contrast Matrix</h2>
        <div className="colour-table-wrap"><table><thead><tr><th scope="col">Colour</th><th scope="col">On white</th><th scope="col">On black</th></tr></thead>
          <tbody>{Object.entries(colours).map(([key,value]) => <tr key={key}><th scope="row">{key}</th>
            {['#FFFFFF', '#000000'].map(background => { const ratio = value && contrastRatio(value, background)
              return <td key={background}>{ratio ? ratio.toFixed(2) + ':1 · ' + (ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'Large text' : 'Fail') : '—'}</td> })}</tr>)}</tbody></table></div>
        {!palettes.length && !semantic.length && <p>Add colours to check their contrast.</p>}</section>}
      {active === 'docs' && <section className="onboarding-panel"><h2>Colour guidance</h2>
        <p>Primitive palettes group shades from 50 to 950 around a base colour at 500. Semantic colours name how a colour is used, such as action text or a surface.</p>
        <p>Use Contrast Matrix to review ratios. AA requires 4.5:1 for normal text and 3:1 for large text.</p></section>}
      {active === 'history' && <section className="onboarding-panel"><h2>Colour history</h2>
        {workspace.colourHistory?.length ? <ol>{workspace.colourHistory.map((entry, index) => <li key={index}>
          <time dateTime={entry.savedAt}>{new Date(entry.savedAt).toLocaleString()}</time> · {Object.keys(entry.colours).length} colours
        </li>)}</ol> : <p>No saved colour changes yet.</p>}</section>}
    </div>
  </>
}
