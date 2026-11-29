import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { contrastRatio, displayPalette, normaliseHex, resolveSemanticColours, restoreColourRevision, generateRamp, isShadeLocked, paletteTokens, shadeSteps, splitColours,
  type ColourHistory, type ColourWorkingDraft, type Colours, type RampMethod, type Shade, type SemanticBindings } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { PaletteContext } from './palette-context.tsx'
import type { Project } from '../domain/project.ts'
import { semanticColourEntries, semanticColourGroups, type BackgroundContrastCheck, type SemanticGroupNames } from '../domain/semantic-colour-groups.ts'
import { ColourRamp } from './colour-ramp.tsx'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { readColourDraft, writeColourDraft, type SaveWorkspace } from './preview-session.ts'
import { useToast } from './toast.tsx'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { PaletteListItem } from './palette-list-item.tsx'
import { PaletteList, PalettePanel, PalettePanelAction } from './palette-panel.tsx'
import { SemanticColourEditor } from './semantic-colour-editor.tsx'
import { SemanticContrastChecks } from './semantic-contrast-checks.tsx'
import { VersionHistory } from './version-history.tsx'
import { ColourInput } from './colour-input.tsx'
import { IconButton } from './icon-button.tsx'
import { SelectInput, TextInput } from './form-fields.tsx'
import discard from './assets/icon-trash.svg'
import exportIcon from './assets/icon-export.svg'
import './colours-page.css'

const route = '#foundations/colours'
const panelId = 'colours-panel'
const tabs = [
  { id: 'primitives', label: 'Primitives' }, { id: 'semantic', label: 'Semantic' },
  { id: 'contrast', label: 'Contrast Matrix' }, { id: 'docs', label: 'Docs' }, { id: 'history', label: 'History' },
].map(tab => ({ ...tab, href: route + '/' + tab.id }))

function exportColours(colours: Colours, bindings: SemanticBindings) {
  const light = resolveSemanticColours(colours, bindings)
  const dark = resolveSemanticColours(colours, bindings, 'dark')
  let source = 'export const colours = ' + JSON.stringify(light, null, 2) + ' as const\n'
  if (Object.values(bindings).some(mapping => mapping?.dark || mapping?.darkDirect)) {
    source += '\nexport const darkColours = ' + JSON.stringify(dark, null, 2) + ' as const\n'
  }
  const url = URL.createObjectURL(new Blob([source], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'polaris-colours.ts'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type RampMethods = NonNullable<WorkspaceDraft['colourRampMethods']>
type PaletteNames = NonNullable<WorkspaceDraft['paletteNames']>

function paletteName(id: string, names: PaletteNames) {
  return (Object.hasOwn(names, id) ? names[id] : undefined) ?? displayPalette(id)
}

function PaletteHeading({ name, inUse, onRename, onDelete }: {
  name: string; inUse: boolean; onRename: (name: string) => string | undefined; onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string>()
  const confirmationId = useId()
  const confirmation = useRef<HTMLDialogElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const restoreFocus = useRef(false)
  useLayoutEffect(() => {
    if (editing) {
      input.current?.focus()
      input.current?.select()
    } else if (restoreFocus.current) {
      restoreFocus.current = false
      editButton.current?.focus()
    }
  }, [editing])

  function close() {
    restoreFocus.current = true
    setError(undefined)
    setEditing(false)
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = String(new FormData(event.currentTarget).get('name')).trim()
    const problem = value ? onRename(value) : 'Enter a palette name.'
    if (problem) {
      setError(problem)
      input.current?.focus()
    } else close()
  }

  return <div className="palette-editor-heading">
    <h2 id="palette-editor-heading" className={editing ? 'sr-only' : undefined}>{name}</h2>
    {editing ? <form className="palette-rename" onSubmit={save} noValidate onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
      }
    }}>
      <TextInput ref={input} label="Palette name" hideLabel name="name" required defaultValue={name} error={error}
        onChange={() => setError(undefined)} />
      <IconButton label="Apply palette name" variant="tertiary" onClick={event => event.currentTarget.form?.requestSubmit()}>
        <span className="palette-action-icon palette-name-apply" aria-hidden="true" />
      </IconButton>
      <IconButton label="Cancel renaming palette" variant="tertiary" onClick={close}>
        <span className="palette-action-icon palette-name-cancel" aria-hidden="true" />
      </IconButton>
    </form> : <>
      <IconButton ref={editButton} label="Rename palette" variant="tertiary" onClick={() => setEditing(true)}>
        <span className="palette-action-icon palette-name-edit" aria-hidden="true" />
      </IconButton>
      <IconButton label="Delete palette" variant="destructive" aria-haspopup="dialog" aria-controls={confirmationId}
        onClick={() => confirmation.current?.showModal()}>
        <span className="palette-action-icon palette-delete-icon" aria-hidden="true" />
      </IconButton>
    </>}
    <dialog className="palette-delete-dialog" ref={confirmation} id={confirmationId}
      aria-labelledby={confirmationId + '-title'} aria-describedby={confirmationId + '-description'}>
      <h2 id={confirmationId + '-title'}>Delete {name}?</h2>
      <div id={confirmationId + '-description'}>
        <p>This removes the palette and all its shades when you save your changes.</p>
        {inUse && <p><strong>This palette is in use.</strong> Reassign any colour mappings or other token references that point to its shades.</p>}
      </div>
      <div className="palette-delete-actions">
        <button className="onboarding-button" type="button" autoFocus onClick={() => confirmation.current?.close()}>Cancel</button>
        <button className="onboarding-button palette-confirm-delete" type="button" onClick={() => {
          confirmation.current?.close()
          onDelete()
        }}>Delete palette</button>
      </div>
    </dialog>
  </div>
}

function PaletteEditor({ project, colours, saved, target, locks, methods, names, savedNames, bindings, semanticTokens, backgroundChecks, onRename, onDelete, onChange }: {
  project: Project; colours: Colours; saved: Colours; target: string | undefined; locks: ReadonlySet<ColourToken>
  methods: RampMethods
  names: PaletteNames; savedNames: PaletteNames; onRename: (names: PaletteNames) => void
  bindings: SemanticBindings
  semanticTokens: readonly ColourToken[]
  backgroundChecks: readonly BackgroundContrastCheck[]
  onDelete: (id: string, tokens: ReadonlySet<ColourToken>) => void
  onChange: (colours: Colours, locks: ReadonlySet<ColourToken>, methods: RampMethods) => void
}) {
  const { palettes } = splitColours(colours)
  function initialShade(id: string | undefined): Shade {
    return shadeSteps.find(shade => encodeURIComponent(`colour.${id}.${shade}`) === target) ?? 500
  }
  const [selection, setSelection] = useState(() => {
    const id = palettes.find(entry => shadeSteps.some(shade => encodeURIComponent(`colour.${entry.id}.${shade}`) === target))?.id ?? palettes[0]?.id
    return { id, shade: initialShade(id) }
  })
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [newBase, setNewBase] = useState('#F97316')
  const items = useRef(new Map<string, HTMLLIElement>())
  const addButton = useRef<HTMLButtonElement>(null)
  const focusAfterDelete = useRef(false)
  const palette = palettes.find(entry => entry.id === selection.id) ?? palettes[0]
  const shade = palette?.id === selection.id ? selection.shade : initialShade(palette?.id)
  const name = palette ? paletteName(palette.id, names) : ''
  const method = palette ? methods[palette.id] ?? 'oklch' : 'oklch'
  const deletionTokens = palette ? paletteTokens(palette.id) : undefined
  const inUse = !!deletionTokens && (
    Object.entries(bindings).some(([token, mapping]) => !deletionTokens.has(token as ColourToken) &&
      (mapping?.light && deletionTokens.has(mapping.light) || mapping?.dark && deletionTokens.has(mapping.dark))) ||
    Object.values(project.versions).some(version => version && Object.values(version.properties)
      .some(property => property.kind === 'colours' && deletionTokens.has(property.token))))
  useLayoutEffect(() => {
    if (!focusAfterDelete.current) return
    focusAfterDelete.current = false
    const next = palette ? items.current.get(palette.id) : addButton.current
    next?.focus()
  }, [palette?.id])

  function nameInUse(name: string, except?: string) {
    return palettes.some(entry => entry.id !== except && paletteName(entry.id, names).toLowerCase() === name.toLowerCase())
  }

  function selectPalette(id: string | undefined) {
    if (id !== palette?.id) setSelection({ id, shade: initialShade(id) })
  }

  function addPalette(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const id = String(data.get('name')).trim().toLowerCase().replace(/\s+/g, '-')
    if (!id || palettes.some(entry => entry.id === id) || nameInUse(displayPalette(id))) {
      setError('Enter a unique palette name.')
      return
    }
    const base = normaliseHex(String(data.get('base')))
    if (!base) return
    updateRamp(id, base)
    selectPalette(id)
    setAdding(false)
  }

  function updateRamp(id: string, base: string, rampMethods = methods) {
    const next = { ...colours }
    const nextLocks = new Set(locks)
    const existing = palettes.find(entry => entry.id === id)
    const ramp = generateRamp(base, rampMethods[id])
    for (const shade of shadeSteps) {
      const token: ColourToken = `colour.${id}.${shade}`
      if (existing && isShadeLocked(existing, shade, locks)) nextLocks.add(token)
      else {
        next[token] = ramp[shade]
        nextLocks.delete(token)
      }
    }
    onChange(next, nextLocks, rampMethods)
  }

  function editShade(shade: Shade, hex?: string) {
    if (!palette || shade === 500) return
    const token: ColourToken = `colour.${palette.id}.${shade}`
    const nextLocks = new Set(locks)
    const locked = isShadeLocked(palette, shade, locks)
    if (hex) {
      if (locked) return
      nextLocks.add(token)
      onChange({ ...colours, [token]: hex }, nextLocks, methods)
    } else if (locked && palette.shades[500]) {
      nextLocks.delete(token)
      onChange({ ...colours, [token]: generateRamp(palette.shades[500], method)[shade] }, nextLocks, methods)
    }
  }

  return <div className="colours-layout primitives-colours-layout">
    <PalettePanel title="Palettes" action={<PalettePanelAction buttonRef={addButton} label="Add palette" expanded={adding}
      onClick={() => { setAdding(!adding); setError(''); setNewBase('#F97316') }} />}>
      {headingId => <>
        {adding && <form className="palette-form" onSubmit={addPalette}>
          <TextInput label="Palette name" name="name" required error={error || undefined} autoFocus />
          <ColourInput label="Base colour · 500" name="base" required value={newBase} onChange={setNewBase} />
          <button className="onboarding-button" type="submit">Create palette</button>
        </form>}
        {palettes.length ? <PaletteList labelledBy={headingId}>
          {palettes.map(entry => <PaletteListItem key={entry.id} palette={entry} name={paletteName(entry.id, names)}
            selected={palette?.id === entry.id} focused={palette?.id === entry.id}
            edited={paletteName(entry.id, names) !== paletteName(entry.id, savedNames) ||
              shadeSteps.some(shade => entry.shades[shade] !== saved[`colour.${entry.id}.${shade}`])}
            onSelect={() => selectPalette(entry.id)}
            itemRef={element => { if (element) items.current.set(entry.id, element); else items.current.delete(entry.id) }} />)}
        </PaletteList> : <p>No primitive palettes yet.</p>}
      </>}
    </PalettePanel>
    {palette ? <section className="onboarding-panel palette-editor" aria-labelledby="palette-editor-heading" key={palette.id}>
      <PaletteHeading name={name} inUse={inUse} onDelete={() => {
        if (!deletionTokens) return
        const index = palettes.indexOf(palette)
        selectPalette((palettes[index + 1] ?? palettes[index - 1])?.id)
        focusAfterDelete.current = true
        onDelete(palette.id, deletionTokens)
      }} onRename={next => {
        if (next === name) return
        if (nameInUse(next, palette.id)) return 'Enter a unique palette name.'
        onRename({ ...names, [palette.id]: next })
      }} />
      <div className="palette-base-controls">
        <ColourInput label="Base colour · 500" context={name} value={palette.shades[500] ?? ''}
          helper={palette.shades[500] ? 'Polaris generates unlocked shades from this colour.'
            : 'Set shade 500 to generate the missing shades. Existing shades stay locked.'}
          onChange={base => updateRamp(palette.id, base)} />
        <SelectInput className="palette-method" label="Method" value={method} onChange={event => {
          const value = event.currentTarget.value as RampMethod
          const nextMethods = { ...methods, [palette.id]: value }
          const base = palette.shades[500]
          if (base) updateRamp(palette.id, base, nextMethods)
          else onChange(colours, locks, nextMethods)
        }}>
          <option value="oklch">OKLCH</option>
          <option value="srgb">sRGB</option>
        </SelectInput>
      </div>
      <ColourRamp key={palette.id} palette={palette} locks={locks} shade={shade} method={method}
        onSelect={step => setSelection({ id: palette.id, shade: step })}
        onEdit={editShade} onUnlock={shade => editShade(shade)} />
    </section> : <section className="onboarding-panel palette-editor" aria-labelledby="palette-editor-heading">
      <h2 id="palette-editor-heading">Palette editor</h2>
      <p className="shade-note">Add a palette to edit its base colour and shades.</p>
    </section>}
    <PaletteContext palette={palette} shade={shade} colours={colours} project={project} bindings={bindings}
      semanticTokens={semanticTokens} backgroundChecks={backgroundChecks} />
  </div>
}

export function ColoursPage({ workspace, view, titleRef, onSave, persistDraft }: {
  workspace: WorkspaceDraft; view: string | undefined; titleRef: Ref<HTMLHeadingElement>; onSave: SaveWorkspace; persistDraft: boolean
}) {
  const toast = useToast()
  const undo = useRef<number>(null)
  const restoreDialog = useRef<HTMLDialogElement>(null)
  const restoreId = useId()
  const saved = workspace.project.foundations.colours
  const [draft, setDraft] = useState(() => persistDraft ? readColourDraft(workspace) : undefined)
  const [draftStored, setDraftStored] = useState(true)
  const [restoreTarget, setRestoreTarget] = useState<ColourHistory>()
  const [justSaved, setJustSaved] = useState(false)
  const savedBindings = workspace.semanticColourBindings ?? {}
  const bindings = draft?.bindings ?? savedBindings
  const colours = draft ? resolveSemanticColours(draft.colours, bindings) : saved
  const locks = new Set(draft?.locks ?? workspace.colourLocks)
  const methods = draft?.methods ?? workspace.colourRampMethods ?? {}
  const savedNames = workspace.paletteNames ?? {}
  const names = draft?.names ?? savedNames
  const groups = draft?.groups ?? workspace.semanticGroupNames ?? {}
  const { semantic, palettes } = splitColours(colours)
  const semanticEntries = semanticColourEntries(semantic, colours, bindings)
  const active = tabs.find(tab => tab.id === view)?.id ?? ([...semanticEntries.keys()].some(key => encodeURIComponent(key) === view) ? 'semantic' : 'primitives')
  const semanticData = draft || active === 'semantic' || active === 'primitives'
    ? semanticColourGroups(semanticEntries, colours, bindings, groups, workspace.project, palettes) : undefined
  const blockedToken = semanticData?.blockers.values().next().value
  const saveBlockReason = blockedToken ? `Resolve the missing mapping for ${blockedToken} before saving.` : undefined
  useEffect(() => {
    if (!justSaved) return
    const timer = window.setTimeout(() => setJustSaved(false), 5000)
    return () => window.clearTimeout(timer)
  }, [justSaved])
  useEffect(() => () => { if (undo.current !== null) toast.dismiss(undo.current) }, [toast])

  function setWorkingDraft(next: ColourWorkingDraft | undefined) {
    if (undo.current !== null) {
      toast.dismiss(undo.current)
      undo.current = null
    }
    setDraft(next)
  }

  function updateDraft(next: Omit<ColourWorkingDraft, 'locks'> & { locks: ReadonlySet<ColourToken> }) {
    const working = { ...next, locks: [...next.locks] }
    setWorkingDraft(working)
    setDraftStored(persistDraft && writeColourDraft(workspace, working))
  }

  function replaceDraft(next: ColourWorkingDraft | undefined) {
    if (persistDraft && !writeColourDraft(workspace, next)) {
      toast.show({ tone: 'danger', title: 'Draft could not be updated', message: 'Your current changes are still open. Try again.' })
      return false
    }
    setWorkingDraft(next)
    setDraftStored(persistDraft)
    setJustSaved(false)
    return true
  }

  function discardDraft() {
    if (!draft || !replaceDraft(undefined)) return
    undo.current = toast.show({ tone: 'neutral', title: 'Colour changes discarded', showTimer: true,
      action: { label: 'Undo', accessibleLabel: 'Undo discard of colour changes', onClick: () => {
        undo.current = null
        setDraft(draft)
        setDraftStored(persistDraft && writeColourDraft(workspace, draft))
      } } })
  }

  function deletePalette(id: string, tokens: ReadonlySet<ColourToken>) {
    const nextColours = { ...colours }
    const nextBindings = { ...bindings }
    const nextLocks = new Set(locks)
    for (const token of tokens) {
      delete nextColours[token]
      delete nextBindings[token]
      nextLocks.delete(token)
    }
    const nextMethods = { ...methods }
    const nextNames = { ...names }
    delete nextMethods[id]
    delete nextNames[id]
    updateDraft({ colours: nextColours, locks: nextLocks, bindings: nextBindings, methods: nextMethods, names: nextNames, groups })
  }

  function downloadColours() {
    try {
      exportColours(saved, workspace.semanticColourBindings ?? {})
      toast.show({ tone: 'success', title: 'Colour export prepared', message: 'The file is named polaris-colours.ts.' })
    } catch {
      toast.show({ tone: 'danger', title: 'Colour export failed', action: { label: 'Retry',
        accessibleLabel: 'Retry exporting colours', onClick: downloadColours } })
    }
  }

  function save(nextDraft?: ColourWorkingDraft) {
    if (!draft || blockedToken) return false
    const settings = { locks: draft.locks, methods, names, bindings, groups }
    if (!onSave({ ...workspace, project: { ...workspace.project, foundations: { ...workspace.project.foundations, colours } },
      colourLocks: settings.locks,
      colourRampMethods: settings.methods,
      paletteNames: settings.names,
      semanticColourBindings: settings.bindings,
      semanticGroupNames: settings.groups,
      colourHistory: [{ savedAt: new Date().toISOString(), colours, settings }, ...(workspace.colourHistory ?? [])] },
    'Colours saved', nextDraft ?? null)) return false
    setWorkingDraft(nextDraft)
    setDraftStored(persistDraft)
    setJustSaved(!nextDraft)
    return true
  }

  function restore(revision: ColourHistory, saveFirst = false) {
    const next = restoreColourRevision(revision, {
      locks: workspace.colourLocks ?? [], methods: workspace.colourRampMethods ?? {}, names: savedNames,
      bindings: savedBindings, groups: workspace.semanticGroupNames ?? {},
    })
    if (!(saveFirst ? save(next) : replaceDraft(next))) return
    restoreDialog.current?.close()
    window.location.hash = route + '/primitives'
    toast.show({ tone: 'info', title: 'Colour version loaded as a draft', ...(revision.settings ? {} : {
      message: 'This older revision stored colour values. Review the mappings before saving.',
    }) })
  }
  return <>
    <PageHeader title="Colours" id="workspace-home" titleRef={titleRef} ancestors={[{ label: 'Foundations', href: '#foundations' }]}
      description="Set the 500 of each palette. Polaris generates 50–950 and lets you review contrast before you save."
      status={draft ? <SaveStatus state={draft.restored ? 'restored' : 'unsaved'} draftStored={persistDraft ? draftStored : undefined} />
        : justSaved ? <SaveStatus state="saved" /> : undefined}
      primary={{ label: 'Save', onClick: () => save(), disabled: !draft || Boolean(blockedToken), disabledReason: !draft
        ? 'No unsaved changes to save.' : saveBlockReason ?? '' }}
      tertiaryActions={[
        { label: 'Discard', icon: discard, iconOnly: true, disabled: !draft, disabledReason: 'No unsaved changes to discard.', onClick: discardDraft },
        { label: 'Export React', icon: exportIcon, iconOnly: true, disabled: !Object.keys(saved).length, disabledReason: 'Save at least one colour before exporting.', onClick: downloadColours },
      ]}
      tabs={{ items: tabs, active, panelId, label: 'Colour views' }} />
    <div id={panelId} role="tabpanel" aria-labelledby={panelId + '-' + active} tabIndex={0}>
      {active === 'primitives' && semanticData && <PaletteEditor project={workspace.project} key={view && !tabs.some(tab => tab.id === view) ? view : 'primitives'}
        target={view} colours={colours} saved={saved} locks={locks} methods={methods} names={names} savedNames={savedNames}
        bindings={bindings} semanticTokens={[...semanticEntries.keys()]} backgroundChecks={semanticData.backgroundChecks} onDelete={deletePalette}
        onRename={names => updateDraft({ colours, locks, bindings, methods, names, groups })}
        onChange={(colours, locks, methods) => updateDraft({ colours, locks, bindings, methods, names, groups })} />}
      {active === 'semantic' && semanticData && <SemanticColourEditor key={view} colours={colours} bindings={bindings}
        saved={saved} savedBindings={savedBindings} data={semanticData} paletteNames={names}
        project={workspace.project} target={view}
        onAddGroup={(prefix, name) => updateDraft({ colours, locks, bindings, methods, names, groups: { ...groups, [prefix]: name } })}
        onChange={(colours, bindings) => updateDraft({ colours, locks, bindings, methods, names, groups })} />}
      {active === 'contrast' && <section className="onboarding-panel"><h2>Contrast Matrix</h2>
        <SemanticContrastChecks project={workspace.project} colours={colours} bindings={bindings} />
        <h3>Reference backgrounds</h3>
        <div className="colour-table-wrap"><table><thead><tr><th scope="col">Colour</th><th scope="col">On white</th><th scope="col">On black</th></tr></thead>
          <tbody>{Object.entries(colours).map(([key,value]) => <tr key={key}><th scope="row">{key}</th>
            {['#FFFFFF', '#000000'].map(background => { const ratio = value && contrastRatio(value, background)
              return <td key={background}>{ratio ? ratio.toFixed(2) + ':1 · ' + (ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'Large text' : 'Fail') : '—'}</td> })}</tr>)}</tbody></table></div>
        {!palettes.length && !semantic.length && <p>Add colours to check their contrast.</p>}</section>}
      {active === 'docs' && <section className="onboarding-panel"><h2>Colour guidance</h2>
        <p>Primitive palettes group shades from 50 to 950 around a base colour at 500. Semantic colours name how a colour is used, such as action text or a surface.</p>
        <p>Use Contrast Matrix to review ratios. AA requires 4.5:1 for normal text and 3:1 for large text.</p></section>}
      {active === 'history' && <section className="onboarding-panel"><h2>Colour history</h2>
        <VersionHistory entries={workspace.colourHistory ?? []} onRestore={revision => {
          if (!draft) restore(revision)
          else {
            setRestoreTarget(revision)
            restoreDialog.current?.showModal()
          }
        }} /></section>}
    </div>
    <dialog className="colour-restore-dialog" ref={restoreDialog} aria-labelledby={restoreId + '-title'}
      aria-describedby={restoreId + '-description'} onClose={() => setRestoreTarget(undefined)}>
      <h2 id={restoreId + '-title'}>Restore colour version?</h2>
      <div id={restoreId + '-description'}>
        <p>Save or discard your current draft before loading the selected version as a new draft.</p>
        {saveBlockReason && <p>{saveBlockReason}</p>}
      </div>
      <div className="colour-restore-actions">
        <button className="onboarding-button" type="button" autoFocus onClick={() => restoreDialog.current?.close()}>Cancel</button>
        <button className="onboarding-button" type="button" onClick={() => restoreTarget && restore(restoreTarget)}>Discard and restore</button>
        <button className="onboarding-button" data-primary="true" type="button" disabled={Boolean(blockedToken)}
          onClick={() => restoreTarget && restore(restoreTarget, true)}>Save and restore</button>
      </div>
    </dialog>
  </>
}
