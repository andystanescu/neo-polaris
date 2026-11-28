import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { TextInput } from './form-fields.tsx'
import { FloatingNavigation, PolarisIsland } from './floating-navigation.tsx'
import { Stepper } from './stepper.tsx'
import { UserMenu } from './user-menu.tsx'
import { WorkspaceSearch } from './workspace-search.tsx'
import type { SearchEntry } from './search-index.ts'
import { PageHeader } from './page-header.tsx'
import type { NavigatorProfile } from './user-menu.tsx'
import { ImportAreaRow } from './import-rows.tsx'
import { ImportProgress } from './import-progress.tsx'
import { getDefaultJobs, getImportJobs, getReviewAreas } from './onboarding-import.ts'
import type { ImportJob } from './onboarding-import.ts'
import { phaseOneProject } from '../fixtures/phase-one.ts'
import { emptyWorkspaceProject, foundationAreas, readWorkspaceTokens } from '../domain/workspace-import.ts'
import type { FoundationImport } from '../domain/workspace-import.ts'
import type { Project } from '../domain/project.ts'
import arrowLeft from './assets/icon-arrow-left.svg'
import arrowRight from './assets/icon-arrow-right.svg'
import check from './assets/icon-check.svg'
import layers from './assets/icon-layers.svg'
import palette from './assets/icon-palette.svg'
import plus from './assets/icon-plus.svg'
import home from './assets/icon-home.svg'
import components from './assets/icon-component.svg'
import library from './assets/icon-book-open.svg'

export type WorkspaceDraft = { name: string; madeBy: string; project: Project; onboardingCompleted?: true }

const steps = ['Workspace', 'Start', 'Review', 'Import'].map((label, index) => ({ id: String(index + 1), label }))
const colourTokenCount = Object.values(phaseOneProject.foundations).reduce((count, group) => count + Object.keys(group).length, 0)
const choices = [
  { id: 'json', label: 'Import a JSON file', detail: 'Import colour and pixel dimension tokens from a local file.', icon: layers },
  { id: 'defaults', label: 'Use Polaris defaults', detail: `${colourTokenCount} foundation tokens and the Phase 1 starter composition.`, icon: palette },
  { id: 'empty', label: 'Start empty', detail: 'The Polaris structure with nothing in it. You build every token yourself.', icon: plus },
] as const

type StartChoice = (typeof choices)[number]['id']
type Area = keyof typeof foundationAreas
const areaKeys = Object.keys(foundationAreas) as Area[]

function Icon({ src, size = 20 }: { src: string; size?: number }) {
  return <img className="onboarding-icon" src={src} width={size} height={size} alt="" />
}

function Action({ children, direction = 'forward', primary = true, onClick, type = 'button', disabled }: {
  children: ReactNode; direction?: 'forward' | 'back'; primary?: boolean
  onClick?: () => void; type?: 'submit' | 'button'; disabled?: boolean
}) {
  return <button className="onboarding-button" data-primary={primary} type={type} onClick={onClick} disabled={disabled}>
    <Icon src={direction === 'forward' ? arrowRight : arrowLeft} />{children}
  </button>
}

export function Onboarding({ navigator, onComplete, onSignOut, jsonImportWorkspace, onCancelImport }: {
  navigator: NavigatorProfile; onComplete: (draft: WorkspaceDraft) => void; onSignOut: () => void
  jsonImportWorkspace?: WorkspaceDraft; onCancelImport?: () => void
}) {
  const importingJson = Boolean(jsonImportWorkspace)
  const [step, setStep] = useState(importingJson ? 2 : 1)
  const [name, setName] = useState(jsonImportWorkspace?.name ?? '')
  const [madeBy, setMadeBy] = useState(jsonImportWorkspace?.madeBy ?? '')
  const [nameError, setNameError] = useState<string>()
  const [start, setStart] = useState<StartChoice>(importingJson ? 'json' : 'defaults')
  const [file, setFile] = useState<File>()
  const [fileError, setFileError] = useState<string>()
  const [reading, setReading] = useState(false)
  const [imported, setImported] = useState<FoundationImport>()
  const [included, setIncluded] = useState<Set<string>>(new Set())
  const [fillGaps, setFillGaps] = useState(!importingJson)
  const [jobs, setJobs] = useState<ImportJob[]>([])
  const [project, setProject] = useState<Project>()
  const heading = useRef<HTMLHeadingElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const filePicker = useRef<HTMLInputElement>(null)
  const reviewAreas = imported ? getReviewAreas(imported.foundations, fillGaps) : []
  const importCount = included.size
  const activeSteps = importingJson
    ? [{ id: '2', label: 'Choose file' }, ...steps.slice(2)]
    : steps.filter(item => item.id === '1' || item.id === '2'
      || (item.id === '3' && start === 'json') || (item.id === '4' && start !== 'empty'))
  const stepNumber = activeSteps.findIndex(item => item.id === String(step)) + 1
  const replacementCount = jsonImportWorkspace ? reviewAreas.flatMap(area => area.items).filter(item =>
    included.has(item.id) && Object.hasOwn(jsonImportWorkspace.project.foundations[item.kind], item.id)).length : 0

  useEffect(() => { heading.current?.focus() }, [step])

  function toggleDefaults(enabled: boolean) {
    if (!imported) return
    const defaults = getReviewAreas(imported.foundations, true)
      .filter(area => area.source === 'Polaris defaults').flatMap(area => area.items.map(item => item.id))
    const next = new Set(included)
    for (const id of defaults) {
      if (enabled) next.add(id)
      else next.delete(id)
    }
    setIncluded(next)
    setFillGaps(enabled)
  }

  function startImport(nextJobs: ImportJob[]) {
    setProject(undefined)
    setJobs(nextJobs)
    setStep(4)
  }

  function chooseFile(candidate?: File) {
    setFileError(undefined)
    setFile(candidate)
    setImported(undefined)
  }

  async function readFile() {
    if (!file || reading) return
    if (file.size > 5_000_000 || !/\.json$/i.test(file.name)) {
      setFileError('Choose a JSON tokens file up to 5 MB.')
      return
    }
    if (imported) { setStep(3); return }
    setReading(true)
    setFileError(undefined)
    try {
      const result = readWorkspaceTokens(await file.text())
      setImported(result)
      setFillGaps(!importingJson)
      setIncluded(new Set(getReviewAreas(result.foundations, !importingJson).flatMap(area => area.items.map(item => item.id))))
      setStep(3)
    } catch (error) {
      setFileError(error instanceof SyntaxError ? 'Could not read this JSON file. Check the format and try again.'
        : error instanceof Error ? error.message : 'Could not read this file.')
    } finally { setReading(false) }
  }

  const title = step === 1 ? 'Define your workspace' : step === 2 ? importingJson ? 'Import JSON' : 'How do you want to start?'
    : step === 3 ? 'Review what Polaris found' : project ? 'Polaris is ready' : 'Importing into Polaris'
  const description = step === 1 ? 'A workspace holds one design system: its tokens, components, patterns and versions. Give it a name to get started.'
    : step === 2 ? importingJson ? `Choose a design tokens JSON file to import into ${name}.`
      : 'Pick a starting point for Polaris. Everything can be changed afterwards, and nothing is shared until you publish v1.0.'
    : step === 3 ? `Read from ${file?.name}. Untick anything you do not want. Nothing is imported until you press Import.`
    : start === 'defaults' ? 'Set up a draft with the Polaris Phase 1 defaults.' : `${importCount} selected tokens from ${file?.name}.`

  return <div className="onboarding">
    <header className="onboarding-header">
      <PolarisIsland />
      <Stepper steps={activeSteps} current={String(step)} label={importingJson ? 'JSON import progress' : 'Onboarding progress'} />
      <UserMenu navigator={navigator} onboarding={!importingJson} onSignOut={onSignOut}
        hasUnsavedChanges={importingJson ? Boolean(file) : Boolean(name || madeBy || file || start !== 'defaults')} />
    </header>
    <main className="onboarding-body" data-wide={step === 3} aria-labelledby="onboarding-title">
      <div className="onboarding-heading">
        <p className="onboarding-overline">Step {stepNumber} of {activeSteps.length}</p>
        <h1 id="onboarding-title" ref={heading} tabIndex={-1}>{title}</h1>
        <p>{description}</p>
      </div>
      {step === 1 && <form className="onboarding-form" noValidate onSubmit={event => {
        event.preventDefault()
        if (!name.trim()) {
          setNameError('Enter a workspace name.')
          nameField.current?.focus()
          return
        }
        setName(name.trim())
        setMadeBy(madeBy.trim())
        setStep(2)
      }}>
        <section className="onboarding-panel" aria-labelledby="onboarding-workspace">
          <h2 id="onboarding-workspace">Workspace</h2>
          <div className="onboarding-fields">
            <TextInput ref={nameField} label="Workspace name" required value={name}
              helper="Required. Shown in the sidebar and every version." error={nameError}
              onChange={event => { setName(event.currentTarget.value); setNameError(undefined) }} />
            <TextInput label="Made by (optional)" value={madeBy} helper="Shown alongside the workspace name." error={undefined}
              onChange={event => setMadeBy(event.currentTarget.value)} />
          </div>
        </section>
        <div className="onboarding-actions"><Action type="submit">Continue</Action></div>
      </form>}
      {step === 2 && <>
        {!importingJson && <fieldset className="onboarding-panel onboarding-choices" disabled={reading}>
          <legend className="sr-only">Choose a starting point</legend>
          {choices.map(choice => <label key={choice.id} className="onboarding-row" data-selected={choice.id === start}>
            <input className="sr-only" type="radio" name="workspace-start" value={choice.id} checked={choice.id === start}
              onChange={() => { setStart(choice.id); setImported(undefined) }} />
            <span className="onboarding-tile"><Icon src={choice.icon} /></span>
            <span className="onboarding-grow"><strong>{choice.label}</strong><small>{choice.detail}</small></span>
            {choice.id === start && <Icon src={check} size={16} />}
          </label>)}
        </fieldset>}
        {start === 'json' && <section className="onboarding-panel" aria-labelledby="onboarding-tokens-file">
          <h2 id="onboarding-tokens-file">Tokens file</h2>
          <div className="onboarding-drop" onDragOver={event => event.preventDefault()} onDrop={event => {
            event.preventDefault()
            if (!reading) chooseFile(event.dataTransfer.files[0])
          }}>
            <Icon src={layers} size={28} />
            <strong>{file?.name ?? 'Drop a tokens file here'}</strong>
            <input ref={filePicker} type="file" accept=".json,application/json" hidden onChange={event => {
              chooseFile(event.currentTarget.files?.[0])
              event.currentTarget.value = ''
            }} />
            <button className="onboarding-button" type="button" disabled={reading} onClick={() => filePicker.current?.click()}>
              {file ? 'Choose another file' : 'Choose file'}
            </button>
            <small>Design tokens JSON, up to 5 MB.</small>
          </div>
          {fileError && <p role="alert" className="onboarding-error">{fileError}</p>}
        </section>}
        <div className="onboarding-actions">
          <Action direction="back" primary={false} disabled={reading}
            onClick={() => { if (importingJson) onCancelImport?.(); else setStep(1) }}>{importingJson ? 'Cancel' : 'Back'}</Action>
          <Action disabled={reading || (start === 'json' && !file)} onClick={() => {
            if (start === 'json') { void readFile(); return }
            if (start === 'empty') { onComplete({ name, madeBy, project: emptyWorkspaceProject }); return }
            startImport(getDefaultJobs())
          }}>{start === 'json' ? reading ? 'Reading file…' : 'Read file' : 'Continue'}</Action>
        </div>
      </>}
      {step === 3 && imported && <>
        <section className="onboarding-panel onboarding-file">
          <span className="onboarding-tile" aria-hidden="true">{'{ }'}</span>
          <div className="onboarding-grow"><strong>{file?.name}</strong><small>{Math.max(1, Math.round((file?.size ?? 0) / 1000))} KB · Design tokens JSON</small></div>
          <button className="onboarding-button" type="button" onClick={() => { chooseFile(); setStep(2) }}>Replace file</button>
        </section>
        <div className="onboarding-badges"><span className="onboarding-badge" role="status">{importCount} selected</span>
          {!!imported.skipped && <span className="onboarding-badge" data-warning="true">{imported.skipped} unsupported · skipped</span>}
        </div>
        <section className="onboarding-panel import-review">
          <table className="onboarding-table" role="table">
            <caption className="sr-only">Review imported areas</caption>
            <thead role="rowgroup"><tr><th scope="col">Area</th><th scope="col">Source</th><th scope="col">Found</th><th scope="col">Status</th></tr></thead>
            {reviewAreas.map(area => <tbody role="rowgroup" key={area.id}><ImportAreaRow area={area}
              selected={area.items.filter(item => included.has(item.id)).map(item => item.id)}
              onChange={selected => {
                const next = new Set(included)
                for (const item of area.items) next.delete(item.id)
                for (const id of selected) next.add(id)
                setIncluded(next)
              }} /></tbody>)}
            {imported.skipped > 0 && <tbody role="rowgroup"><ImportAreaRow
              area={{ id: 'unsupported', label: 'Unsupported', items: [], source: 'JSON file',
                unsupported: imported.skipped, detail: 'Polaris could not read these token types or values.' }}
              selected={[]} onChange={() => {}} /></tbody>}
          </table>
        </section>
        <section className="onboarding-panel">
          <h2>What happens when you import</h2>
          {!importingJson && <label className="import-fill"><input type="checkbox" checked={fillGaps} onChange={event => toggleDefaults(event.currentTarget.checked)} />
            Fill gaps with Polaris defaults</label>}
          <p>{importingJson ? 'Selected tokens are merged into your existing workspace.'
            : 'Selected items are added to your draft. Polaris starter tokens can fill missing colours and dimensions.'}</p>
          {replacementCount > 0 && <p>{replacementCount === 1 ? 'One selected token replaces an existing value.'
            : `${replacementCount} selected tokens replace existing values.`} Deselect any values you want to keep.</p>}
        </section>
        <div className="onboarding-actions">
          <Action direction="back" primary={false} onClick={() => setStep(2)}>Back</Action>
          <Action disabled={!importCount} onClick={() => startImport(getImportJobs(reviewAreas, included, false))}>
            Import {importCount} {importCount === 1 ? 'item' : 'items'}
          </Action>
        </div>
      </>}
      {step === 4 && <>
        <ImportProgress jobs={jobs} onReady={setProject} baseProject={jsonImportWorkspace?.project ?? emptyWorkspaceProject} />
        <div className="onboarding-actions">
          {!project && <Action primary={false} direction="back" onClick={() => setStep(start === 'json' ? 3 : 2)}>Cancel import</Action>}
          <Action disabled={!project} onClick={() => {
            if (project) onComplete({ name, madeBy, project })
          }}>Go to Home</Action>
        </div>
      </>}
    </main>
  </div>
}

const homeArea = { id: 'home', label: 'Home', icon: home }
const workspaceAreas = [
  homeArea,
  { id: 'foundations', label: 'Foundations', icon: palette },
  { id: 'components', label: 'Components', icon: components },
  { id: 'library', label: 'Library', icon: library },
]

function workspaceLocation() {
  const [id, item, view] = window.location.hash.slice(1).split('/')
  return { area: workspaceAreas.find(area => area.id === id) ?? homeArea, item, view }
}

const componentViews = [
  { id: 'overview', label: 'Overview' },
  { id: 'docs', label: 'Docs' },
  { id: 'accessibility', label: 'Accessibility' },
]

function rememberedComponentView(id: string) {
  try { return sessionStorage.getItem(`polaris.component-view.${id}`) } catch { return null }
}

const areaDescriptions = {
  foundations: 'Review the colour, spacing, radius, and breakpoint tokens in this workspace.',
  components: 'Browse the reusable components in this workspace.',
  library: 'Browse the components, patterns, and layouts that make up this workspace.',
}

export function WorkspaceHome({ navigator, workspace, workspaceSaved, replayOnboarding, onDefineWorkspace, onImportJson, onSignOut }: {
  navigator: NavigatorProfile; workspace: WorkspaceDraft | undefined; workspaceSaved: boolean; replayOnboarding: boolean
  onDefineWorkspace: () => void; onImportJson: () => void; onSignOut: () => void
}) {
  const title = useRef<HTMLHeadingElement>(null)
  const [location, setLocation] = useState(workspaceLocation)
  const { area, item, view } = workspace ? location : { area: homeArea, item: undefined, view: undefined }
  const project = workspace?.project ?? emptyWorkspaceProject
  const content = useRef<HTMLElement>(null)
  useEffect(() => {
    title.current?.focus()
    function followHash() { setLocation(workspaceLocation()) }
    window.addEventListener('hashchange', followHash)
    return () => window.removeEventListener('hashchange', followHash)
  }, [])
  useEffect(() => {
    const target = item && content.current?.querySelector<HTMLElement>(`[data-search-target="${CSS.escape(item)}"]`)
    if (target) target.focus()
  }, [area.id, item])
  function navigate(id: string, entry?: SearchEntry) {
    window.location.hash = entry ? `${id}/${encodeURIComponent(entry.id)}` : id
    setLocation(workspaceLocation())
    if (entry && area.id === id && item === encodeURIComponent(entry.id)) {
      content.current?.querySelector<HTMLElement>(`[data-search-target="${CSS.escape(item)}"]`)?.focus()
    }
  }
  const tokens = Object.values(project.foundations).reduce((count, group) => count + Object.keys(group).length, 0)
  const entities = Object.values(project.entities).filter(entity => entity !== undefined)
  const visibleEntities = area.id === 'components' ? entities.filter(entity => entity.kind === 'component') : entities
  const component = area.id === 'components' && item
    ? visibleEntities.find(entity => encodeURIComponent(entity.id) === item) : undefined
  const version = component && Object.values(project.versions).find(candidate =>
    candidate?.kind === 'component' && candidate.entityId === component.id)
  const selectedView = view ?? (component ? rememberedComponentView(component.id) : null)
  const activeView = componentViews.find(tab => tab.id === selectedView)?.id ?? 'overview'
  useEffect(() => {
    if (!component || view !== activeView) return
    try { sessionStorage.setItem(`polaris.component-view.${component.id}`, activeView) } catch { /* Keep the view in the URL. */ }
  }, [component, activeView, view])
  const panelId = 'workspace-component-panel'
  return <div className="onboarding workspace-shell">
    <header className="onboarding-header">
      <FloatingNavigation items={workspace ? workspaceAreas : [homeArea]} current={area.id} profile={navigator.name}
        workspace={workspace ? (workspace.madeBy ? `${workspace.name} by ${workspace.madeBy}` : workspace.name) : 'No workspace'} onNavigate={navigate} />
      <div className="workspace-global-actions">
        {workspace && <WorkspaceSearch project={project} workspaceName={workspace.name} onOpen={entry => navigate(entry.area, entry)} />}
        <UserMenu navigator={navigator} onSignOut={onSignOut} hasUnsavedChanges={Boolean(workspace && !workspaceSaved)} />
      </div>
    </header>
    <main className="onboarding-body" aria-labelledby="workspace-home" ref={content}>
      {workspace && !workspaceSaved && <p role="status">{replayOnboarding
        ? 'This workspace is for the onboarding replay. It is available until you refresh or sign out.'
        : 'This browser could not save the workspace. It remains available in this tab.'}</p>}
      {component ? <PageHeader title={component.name} id="workspace-home" titleRef={title}
        ancestors={[{ label: 'Components', href: '#components' }]}
        {...(version ? {
          description: version.contract.intendedUse,
          version: version.number,
          tabs: {
            active: activeView, panelId, label: `${component.name} views`,
            items: componentViews.map(tab => ({ ...tab, href: `#components/${item}/${tab.id}` })),
          },
        } : {})} />
        : area.id === 'home' ? <PageHeader title="Home" id="workspace-home" titleRef={title}
          {...(workspace ? {
            description: 'Review your workspace foundations and browse the components, patterns, and layouts in your draft.',
            meta: workspace.madeBy ? `${workspace.name} by ${workspace.madeBy}` : workspace.name,
            primary: { label: 'Import JSON', onClick: onImportJson, icon: layers },
          } : {
            description: 'Define a workspace to get started with your design system.',
            primary: { label: 'Define workspace', onClick: onDefineWorkspace, icon: arrowRight },
          })} />
          : <PageHeader title={area.label} id="workspace-home" titleRef={title}
            description={areaDescriptions[area.id as keyof typeof areaDescriptions]} />}
      {area.id === 'home' && workspace && <section className="onboarding-panel">
        <h2>Workspace draft</h2>
        <p>{tokens} foundation {tokens === 1 ? 'token' : 'tokens'} / {entities.length} library items</p>
      </section>}
      {area.id === 'foundations' && areaKeys.map(key => <section className="onboarding-panel" key={key}>
        <h2>{foundationAreas[key]}</h2>
        {Object.keys(project.foundations[key]).length > 0 ? <dl className="workspace-tokens">
          {Object.entries(project.foundations[key]).map(([token, value]) => <div key={token}
            className="workspace-search-target" data-search-target={encodeURIComponent(token)} tabIndex={-1}>
            <dt>{token}</dt><dd>{value}{typeof value === 'number' ? 'px' : ''}</dd>
          </div>)}
        </dl> : <p>No tokens yet.</p>}
      </section>)}
      {component && (version ? <section className="onboarding-panel workspace-search-target" id={panelId} role="tabpanel"
        aria-labelledby={`${panelId}-${activeView}`} data-search-target={item} tabIndex={0}>
        {activeView === 'overview' && <><h2>Overview</h2><p>Purpose: {version.contract.purpose}</p></>}
        {activeView === 'docs' && <><h2>Behaviour</h2>{version.contract.behaviour.length
          ? <ul>{version.contract.behaviour.map(note => <li key={note}>{note}</li>)}</ul> : <p>No behaviour guidance yet.</p>}</>}
        {activeView === 'accessibility' && <><h2>Accessibility</h2>{version.contract.accessibility.length
          ? <ul>{version.contract.accessibility.map(note => <li key={note}>{note}</li>)}</ul> : <p>No accessibility guidance yet.</p>}</>}
      </section> : <section className="onboarding-panel" data-search-target={item} tabIndex={-1}><p>No version details yet.</p></section>)}
      {!component && (area.id === 'components' || area.id === 'library') && <section className="onboarding-panel">
        <h2>{area.id === 'components' ? 'Workspace components' : 'Workspace library'}</h2>
        {visibleEntities.length > 0 ? <ul className="onboarding-list">{visibleEntities.map(entity =>
          <li className="import-task-row workspace-search-target" key={entity.id}
            data-search-target={encodeURIComponent(entity.id)} tabIndex={-1}>
            <strong>{entity.kind === 'component' ? <a href={`#components/${encodeURIComponent(entity.id)}`}>{entity.name}</a> : entity.name}</strong>
            <small>{entity.kind}</small></li>)}
        </ul> : <p>This workspace has no {area.id === 'components' ? 'components' : 'library items'} yet.</p>}
      </section>}
    </main>
  </div>
}
