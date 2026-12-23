import { decodeDependencySection, EntityDependencyPanel } from './asset-dependencies-panel.tsx'
import { entityDependencyHref, foundationEditorHref, type FoundationAssetKind } from '../domain/asset-dependencies.ts'
import { useReactAssetDownloadMenu } from './react-asset-download.ts'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { keepSidePanelsPinned } from './workspace-side-panels.ts'
import { readBrandingDraft, readColourDraft, type SaveWorkspace } from './preview-session.ts'
import { emptyBranding } from '../domain/branding.ts'
import { storeLogoAsset } from './branding-assets.ts'
import { colourDocIssues, coloursLibraryDoc, PublishedColoursDocs, publishedColourDocs, workingColourDocs } from './colours-docs.tsx'
import type { ReactNode } from 'react'
import { SelectInput, TextInput } from './form-fields.tsx'
import { FloatingNavigation, PolarisIsland } from './floating-navigation.tsx'
import { Stepper } from './stepper.tsx'
import { UserMenu } from './user-menu.tsx'
import { FigmaImportReport } from './figma-import-report.tsx'
import { FigmaDraftDetails } from './figma-draft-details.tsx'
import { WorkspaceImportDialog } from './workspace-import-dialog.tsx'
import { JsonFileUpload } from './json-file-upload.tsx'
import { WorkspaceSearch } from './workspace-search.tsx'
import type { SearchEntry } from './search-index.ts'
import { PageHeader } from './page-header.tsx'
import { TypographyDialog } from './typography-components.tsx'
import { savedVersionOptions, VersionPicker } from './version-picker.tsx'
import { FirstTimeSetupPanel, setupItems, type SetupAction } from './first-time-setup-panel.tsx'
import { SetupDestination } from './setup-destination.tsx'
import { currentVersion, libraryVersion, ComponentsCatalogue, EntityCard, FoundationCards, FoundationDetails } from './catalogue.tsx'
import { categories, categoryNames, entityAreas } from '../domain/catalogue.ts'
import { useWorkspaceScan } from './use-workspace-scan.ts'
import { HealthByArea } from './health-by-area.tsx'
import { RecentVersionsPanel } from './recent-versions-panel.tsx'
import { BackgroundContrastSummary } from './background-contrast-summary.tsx'
import { NeedsAttentionPanel } from './needs-attention-panel.tsx'
import { ComponentWorkbench } from './component-workbench.tsx'
import { DetailedComponentEditor } from './detailed-component-editor.tsx'
import { FoundationEditor, iconsLibraryDoc, PublishedIconsDocs } from './foundation-editor.tsx'
import { BrandingPage } from './branding-page.tsx'
import { BrandingDocs, brandingLibraryDoc } from './branding-docs.tsx'
import { brandingTokens } from '../domain/branding.ts'
import { TypographyPage } from './typography-page.tsx'
import { DimensionsPage } from './dimensions-page.tsx'
import { ElevationPage } from './elevation-page.tsx'
import { publishedFoundationState } from '../domain/foundation-publication.ts'
import { useTheme } from './theme.ts'
import { dimensionLabels } from '../domain/dimensions.ts'
import { PublishedTypographyDocs, typographyLibraryDoc } from './typography-docs.tsx'
import { ColoursPage } from './colours-page.tsx'
import { HomeUsageStats } from './home-usage-stats.tsx'
import { HomeJumpIn } from './home-jump-in.tsx'
import { WorkspaceCompleteness, WorkspaceProposals } from './workspace-review.tsx'
import type { NavigatorProfile } from './user-menu.tsx'
import { ImportAreaRow } from './import-rows.tsx'
import { ImportProgress } from './import-progress.tsx'
import { getDefaultJobs, getImportJobs, getReviewAreas, mapStarterColours } from './onboarding-import.ts'
import { addCssComponents, cssComponentVersion, cssImportSelection } from '../domain/css-component-import.ts'
import { emptyFoundationGroups } from '../domain/json-foundations.ts'
import type { ImportJob } from './onboarding-import.ts'
import { phaseOneProject } from '../fixtures/phase-one.ts'
import { emptyWorkspaceProject, mergeImportedColourBindings, protectWorkspaceImports, recordWorkspaceImport, type ImportChoices,
  rebaseColourDraftAfterImport, reconcileJsonTokenFiles, reviewImportedColourMappings } from '../domain/workspace-import.ts'
import { lockedShadeTokens } from '../domain/colours.ts'
import type { JsonImportReview, ReviewedJsonFile, ReviewedJsonImport } from '../domain/workspace-import.ts'
import { entityDeletion, type Project, type Version } from '../domain/project.ts'
import { figmaSegmentId, figmaSegmentedControlId, prepareSegmentedPattern } from '../domain/segmented-pattern.ts'
import { configureFilterTagLibrary, figmaFilterTagGroupId, figmaFilterTagId } from '../domain/filter-tag-design.ts'
import { figmaTextInputId, legacyInputVariant } from '../domain/text-input-design.ts'
import arrowLeft from './assets/icon-arrow-left.svg'
import arrowRight from './assets/icon-arrow-right.svg'
import check from './assets/icon-check.svg'
import layers from './assets/icon-layers.svg'
import palette from './assets/icon-palette.svg'
import plus from './assets/icon-plus.svg'
import home from './assets/icon-home.svg'
import components from './assets/icon-component.svg'
import library from './assets/icon-book-open.svg'

import { firstTimeSetup, type WorkspaceDraft } from '../domain/first-time-setup.ts'

const steps = ['Workspace', 'Start', 'Review', 'Import'].map((label, index) => ({ id: String(index + 1), label }))
const colourTokenCount = Object.values(phaseOneProject.foundations).reduce((count, group) => count + Object.keys(group).length, 0)
const choices = [
  { id: 'json', label: 'Import design files', detail: 'Import tokens, stylesheets and artwork from files or a ZIP bundle.', icon: layers },
  { id: 'defaults', label: 'Use Polaris defaults', detail: `${colourTokenCount} foundation tokens and the Phase 1 starter composition.`, icon: palette },
  { id: 'empty', label: 'Start empty', detail: 'The Polaris structure with nothing in it. You build every token yourself.', icon: plus },
] as const

type StartChoice = (typeof choices)[number]['id']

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

function selectableImportIds(review: JsonImportReview, fillGaps: boolean) {
  return [...getReviewAreas(review.foundations, fillGaps).flatMap(area => area.items.map(item => item.id)),
    ...(review.cssComponents ?? []).map(item => cssImportSelection(item.id)),
    ...Object.keys(review.logos ?? {}).map(slot => 'branding:' + slot)]
}

export function Onboarding({ navigator, onComplete, onSignOut, onClearWorkspace, startEmpty = false, jsonImportWorkspace, initialImport, onReturnToImport }: {
  navigator: NavigatorProfile; onComplete: SaveWorkspace; onSignOut: () => void
  onClearWorkspace?: () => boolean; startEmpty?: boolean
  jsonImportWorkspace?: WorkspaceDraft; initialImport?: ReviewedJsonImport; onReturnToImport?: () => void
}) {
  const importingJson = Boolean(jsonImportWorkspace)
  const [step, setStep] = useState(initialImport ? 3 : 1)
  const [name, setName] = useState(jsonImportWorkspace?.name ?? '')
  const [madeBy, setMadeBy] = useState(jsonImportWorkspace?.madeBy ?? '')
  const [nameError, setNameError] = useState<string>()
  const [start, setStart] = useState<StartChoice>(importingJson ? 'json' : startEmpty ? 'empty' : 'defaults')
  const [files, setFiles] = useState<ReviewedJsonFile[]>(initialImport?.files ?? [])
  const [reading, setReading] = useState(false)
  const [duplicateChoices, setDuplicateChoices] = useState<ImportChoices>({})
  const publishedFoundations = useMemo(() => jsonImportWorkspace
    ? publishedFoundationState(jsonImportWorkspace).project.foundations : emptyFoundationGroups(), [jsonImportWorkspace])
  const [imported, setImported] = useState<JsonImportReview | undefined>(() => initialImport && jsonImportWorkspace
    ? protectWorkspaceImports(initialImport.result, jsonImportWorkspace, readBrandingDraft(jsonImportWorkspace), {}, publishedFoundations)
    : initialImport?.result)
  const [included, setIncluded] = useState(() => new Set(imported ? selectableImportIds(imported, false) : []))
  const [fillGaps, setFillGaps] = useState(!importingJson)
  const [jobs, setJobs] = useState<ImportJob[]>([])
  const [project, setProject] = useState<Project>()
  const [finishing, setFinishing] = useState(false)
  const [importError, setImportError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const reviewAreas = imported ? getReviewAreas(imported.foundations, fillGaps, imported.colourModes) : []
  const existingColours = jsonImportWorkspace?.project.foundations.colours
  const unmappedAliases = step === 3 && imported ? reviewImportedColourMappings(imported, included, jsonImportWorkspace?.semanticColourBindings,
    existingColours, { ...existingColours, ...Object.fromEntries(reviewAreas.find(area => area.id === 'colours')?.items
      .filter(item => included.has(item.id)).map(item => [item.token, item.value]) ?? []) }).unmapped : []
  const sourceLabel = files.length === 1 ? files[0]?.file.name : `${files.length} source files`
  const importCount = included.size
  const activeSteps = importingJson
    ? steps.slice(2)
    : steps.filter(item => item.id === '1' || item.id === '2'
      || (item.id === '3' && start === 'json') || (item.id === '4' && start !== 'empty'))
  const stepNumber = activeSteps.findIndex(item => item.id === String(step)) + 1
  const replacementCount = jsonImportWorkspace ? reviewAreas.flatMap(area => area.items).filter(item =>
    included.has(item.id) && Object.hasOwn(jsonImportWorkspace.project.foundations[item.kind] ?? {}, item.token)).length : 0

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

  function reviewFiles() {
    const result = reconcileJsonTokenFiles(files)
    setDuplicateChoices({})
    setImported(result)
    setFillGaps(true)
    setIncluded(new Set(selectableImportIds(result, true)))
    setStep(3)
  }

  function chooseDuplicate(id: string, choice: string) {
    if (!imported) return
    const next = { ...duplicateChoices, [id]: choice }
    const foundations = jsonImportWorkspace?.project.foundations
    const reconciled = reconcileJsonTokenFiles(files, foundations?.colours, jsonImportWorkspace?.colourLocks, foundations, next)
    let review = reconciled
    if (jsonImportWorkspace) {
      const branding = readBrandingDraft(jsonImportWorkspace)
      review = protectWorkspaceImports(reconciled, jsonImportWorkspace, branding, next, publishedFoundations)
      const stale = review.decisions?.filter(decision => decision.id !== id && decision.current && next[decision.id] &&
        imported.decisions?.find(previous => previous.id === decision.id)?.options[0]?.detail !== decision.options[0]?.detail)
      if (stale?.length) {
        for (const decision of stale) delete next[decision.id]
        review = protectWorkspaceImports(reconciled, jsonImportWorkspace, branding, next, publishedFoundations)
      }
    }
    const previousIds = new Set(selectableImportIds(imported, fillGaps))
    setIncluded(new Set(selectableImportIds(review, fillGaps).filter(item => included.has(item) || !previousIds.has(item))))
    setDuplicateChoices(next)
    setImported(review)
  }

  function returnToFile() {
    if (onReturnToImport) onReturnToImport()
    else setStep(2)
  }

  async function finishImport() {
    if (!project || finishing) return
    setFinishing(true)
    setImportError('')
    try {
      const result = start === 'json' ? imported : undefined
      let workspace: WorkspaceDraft = { ...jsonImportWorkspace, name, madeBy, project: result?.cssComponents?.length
        ? addCssComponents(project, result.cssComponents, included, publishedFoundations) : project }
      if (result) workspace = { ...workspace,
        semanticColourBindings: mergeImportedColourBindings(result, included, jsonImportWorkspace?.semanticColourBindings,
          jsonImportWorkspace?.project.foundations.colours, project.foundations.colours),
        ...(jsonImportWorkspace ? { colourLocks: lockedShadeTokens(
          jsonImportWorkspace.project.foundations.colours, jsonImportWorkspace.colourLocks,
        ) } : {}),
      }
      const starterColourIds = reviewAreas.find(area => area.id === 'colours' && area.source === 'Polaris defaults')?.items
        .filter(item => included.has(item.id)).map(item => item.id)
      if (start === 'defaults') workspace = mapStarterColours(workspace)
      else if (starterColourIds?.length) workspace = mapStarterColours(workspace, new Set(starterColourIds))
      let brandingDraft = jsonImportWorkspace && readBrandingDraft(jsonImportWorkspace)
      let failedLogos = 0
      let importedLogos = 0
      let branding = workspace.brandingHistory?.[0]?.branding ?? emptyBranding
      for (const slot of ['full', 'dark', 'small'] as const) {
        const artwork = result?.logos?.[slot]
        if (!artwork || !included.has('branding:' + slot)) continue
        try {
          const asset = await storeLogoAsset(artwork.file, new AbortController().signal)
          const apply = (target: typeof branding) => slot === 'small' ? { ...target, small: asset }
            : { ...target, artwork: { ...target.artwork, [slot === 'full' ? 'light' : 'dark']: asset } }
          branding = apply(branding)
          if (brandingDraft) brandingDraft = apply(brandingDraft)
          importedLogos++
        } catch { failedLogos++ }
      }
      if (importedLogos) workspace = { ...workspace, brandingHistory: [
        { savedAt: new Date().toISOString(), branding }, ...workspace.brandingHistory ?? [],
      ] }
      if (failedLogos && failedLogos === importCount) {
        setImportError('The selected artwork could not be stored. Check the files or browser storage and try again.')
        return
      }
      if (result) workspace = recordWorkspaceImport(workspace, result, included)
      const draft = jsonImportWorkspace && rebaseColourDraftAfterImport(jsonImportWorkspace, workspace, readColourDraft(jsonImportWorkspace))
      if (!onComplete(workspace, failedLogos ? `Ready items imported. ${failedLogos} logo file(s) could not be stored.`
        : result ? 'Design files imported' : 'Workspace created', draft, undefined,
      result ? { requirePersistence: true, importDrafts: brandingDraft ? { branding: brandingDraft } : {} } : undefined)) {
        setImportError('The workspace could not be saved. Your current import selections are still available.')
      }
    } finally { setFinishing(false) }
  }

  const title = step === 1 ? 'Define your workspace' : step === 2 ? 'How do you want to start?'
    : step === 3 ? 'Review what Polaris found' : project ? 'Polaris is ready' : 'Importing into Polaris'
  const description = step === 1 ? 'A workspace holds one design system: its tokens, components, patterns and versions. Give it a name to get started.'
    : step === 2 ? 'Pick a starting point for Polaris. Everything can be changed afterwards, and nothing is shared until you publish v1.0.'
    : step === 3 ? `Read from ${sourceLabel}. Choose which items to import.`
    : start === 'defaults' ? 'Set up a draft with the Polaris Phase 1 defaults.' : `${importCount} selected items from ${sourceLabel}.`

  return <div className="onboarding">
    <header className="onboarding-header">
      <PolarisIsland />
      <Stepper steps={activeSteps} current={String(step)} label={importingJson ? 'Design import progress' : 'Onboarding progress'} />
      <UserMenu navigator={navigator} onboarding={!importingJson} onSignOut={onSignOut} onClearWorkspace={onClearWorkspace}
        hasUnsavedChanges={importingJson ? files.length > 0 : Boolean(name || madeBy || files.length || start !== (startEmpty ? 'empty' : 'defaults'))} />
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
        <fieldset className="onboarding-panel onboarding-choices" disabled={reading}>
          <legend className="sr-only">Choose a starting point</legend>
          {choices.map(choice => <label key={choice.id} className="onboarding-row" data-selected={choice.id === start}>
            <input className="sr-only" type="radio" name="workspace-start" value={choice.id} checked={choice.id === start}
              onChange={() => { setStart(choice.id); setImported(undefined) }} />
            <span className="onboarding-tile"><Icon src={choice.icon} /></span>
            <span className="onboarding-grow"><strong>{choice.label}</strong><small>{choice.detail}</small></span>
            {choice.id === start && <Icon src={check} size={16} />}
          </label>)}
        </fieldset>
        {start === 'json' && <section className="onboarding-panel" aria-labelledby="onboarding-tokens-file">
          <h2 id="onboarding-tokens-file">Design files</h2>
          <JsonFileUpload files={files} onChange={setFiles} onReadingChange={setReading} />
        </section>}
        <div className="onboarding-actions">
          <Action direction="back" primary={false} disabled={reading}
            onClick={() => setStep(1)}>Back</Action>
          <Action disabled={reading || (start === 'json' && !files.length)} onClick={() => {
            if (start === 'json') { reviewFiles(); return }
            if (start === 'empty') { onComplete({ name, madeBy, project: emptyWorkspaceProject }); return }
            startImport(getDefaultJobs())
          }}>{start === 'json' ? 'Review files' : 'Continue'}</Action>
        </div>
      </>}
      {step === 3 && imported && <>
        <section className="onboarding-panel onboarding-file">
          <span className="onboarding-tile" aria-hidden="true">{'{ }'}</span>
          <div className="onboarding-grow"><strong>{files.length === 1 ? 'Source file' : 'Source files'}</strong>
            {files.map(({ file, mode }, index) => <small key={index}>{file.name} · {mode === 'shared' ? 'Both modes' : mode === 'light' ? 'Light' : 'Dark'}</small>)}</div>
          <button className="onboarding-button" type="button" onClick={returnToFile}>Edit files</button>
        </section>
        <div className="onboarding-badges"><span className="onboarding-badge" role="status">{importCount} ready to import</span>
          {!!imported.skipped && <span className="onboarding-badge" data-warning="true">{imported.skipped} need review</span>}
        </div>
        {(Boolean(imported.decisions?.length) || imported.conflicts.length > 0) && <section className="onboarding-panel">
          <h2>Duplicate names</h2>
          {imported.decisions?.map(decision => <div key={decision.id}>
            <SelectInput label={decision.name} value={duplicateChoices[decision.id] ?? ''} onChange={event =>
              chooseDuplicate(decision.id, event.currentTarget.value)}>
              <option value="">{decision.keep}</option>
              {decision.options.map((option, index) => <option key={index} value={String(index)}>
                {option.label}{decision.options.length > 1 ? ' · Option ' + (index + 1) : ''}
              </option>)}
            </SelectInput>
            <details><summary>Compare attributes</summary><dl>
              {decision.current && <><dt>Workspace</dt><dd className="import-attributes">{decision.current}</dd></>}
              {decision.options.map((option, index) => <Fragment key={index}>
                <dt>{option.label}{decision.options.length > 1 ? ' · Option ' + (index + 1) : ''}</dt>
                <dd className="import-attributes">{option.detail}</dd>
              </Fragment>)}
            </dl></details>
          </div>)}
          {imported.conflicts.length > 0 && <ul>{imported.conflicts.map(({ token, files }, index) =>
            <li key={index}>{token} · {files.join(', ')}</li>)}</ul>}
        </section>}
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
              area={{ id: 'unsupported', label: 'Needs review', items: [], source: 'Import',
                unsupported: imported.skipped, detail: 'See the unmapped source items below.' }}
              selected={[]} onChange={() => {}} /></tbody>}
          </table>
        </section>
        {!!imported.cssComponents?.length && <section className="onboarding-panel">
          <h2>Components from CSS</h2>
          <p>Polaris creates an editable component for each supported class. Review the generated label and any unmapped styles in the component editor.</p>
          {imported.cssComponents.map(item => {
            const id = cssImportSelection(item.id)
            const findings = cssComponentVersion(item, publishedFoundations).cssImport?.findings ?? []
            return <div key={id}>
              <label className="import-fill"><input type="checkbox" checked={included.has(id)} onChange={event => {
                const next = new Set(included)
                if (event.currentTarget.checked) next.add(id)
                else next.delete(id)
                setIncluded(next)
              }} />{item.name} · {item.source}</label>
              {!!findings.length && <details><summary>{findings.length} CSS declarations to review</summary>
                <ul>{findings.map((finding, index) => <li key={index}><code>{finding.selector} · {finding.declaration}</code> · {finding.reason}</li>)}</ul>
              </details>}
            </div>
          })}
        </section>}
        {!!Object.keys(imported.logos ?? {}).length && <section className="onboarding-panel">
          <h2>Brand artwork</h2>
          {Object.entries(imported.logos ?? {}).map(([slot, item]) => item && <label key={slot} className="import-fill">
            <input type="checkbox" checked={included.has('branding:' + slot)} onChange={event => {
              const next = new Set(included)
              if (event.currentTarget.checked) next.add('branding:' + slot)
              else next.delete('branding:' + slot)
              setIncluded(next)
            }} />{slot === 'full' ? 'Full logo' : slot === 'dark' ? 'Dark logo' : 'Small logo'} · {item.file.name}</label>)}
        </section>}
        {!!imported.kept?.length && <details className="onboarding-panel">
          <summary>Existing workspace items kept ({imported.kept.length})</summary>
          <p>Import keeps existing edits and mappings when they differ from the last import.</p>
          <ul>{imported.kept.map(token => <li key={token}>{token}</li>)}</ul>
        </details>}
        {!!imported.missingAssets?.length && <details className="onboarding-panel">
          <summary>Add artwork later ({imported.missingAssets.length} files)</summary>
          <p>Import the ready items now. Add these SVGs through Import when you have them.</p>
          <ul>{imported.missingAssets.map(path => <li key={path}>{path}</li>)}</ul>
        </details>}
        {imported.lockedShades.length > 0 && <details className="onboarding-panel">
          <summary>Locked shades skipped ({imported.lockedShades.length})</summary>
          <p>Unlock these shades in Primitives before importing new values for them.</p>
          <ul>{imported.lockedShades.map(token => <li key={token}><code>{token}</code></li>)}</ul>
        </details>}
        {imported.unsupported.length > 0 && <details className="onboarding-panel">
          <summary>Unmapped source items</summary>
          <ul>{imported.unsupported.map(({ token, reason }, index) => <li key={index}><strong>{token}</strong> · {reason}</li>)}</ul>
        </details>}
        {!!imported.notes?.length && <details className="onboarding-panel">
          <summary>Inventory notes</summary>
          <ul>{imported.notes.map(({ token, reason }, index) => <li key={index}><strong>{token}</strong> · {reason}</li>)}</ul>
        </details>}
        {unmappedAliases.length > 0 && <details className="onboarding-panel">
          <summary>Unmapped colour aliases ({unmappedAliases.length})</summary>
          <p>These semantic colours can be imported. The listed modes need a matching primitive shade.</p>
          <ul>{unmappedAliases.map(({ token, mode, reason }) => <li key={`${token}:${mode}`}>
            <strong>{token} · {mode === 'light' ? 'Light' : 'Dark'}</strong> · {reason}
          </li>)}</ul>
        </details>}
        <section className="onboarding-panel">
          <h2>What happens when you import</h2>
          {!importingJson && <label className="import-fill"><input type="checkbox" checked={fillGaps} onChange={event => toggleDefaults(event.currentTarget.checked)} />
            Fill gaps with Polaris defaults</label>}
          <p>{importingJson ? 'Selected items are merged into your existing workspace.'
            : 'Selected items are added to your draft. Polaris starter tokens can fill missing colours and dimensions.'}</p>
          {replacementCount > 0 && <p>{replacementCount === 1 ? 'One selected token replaces an existing value.'
            : `${replacementCount} selected tokens replace existing values.`} Deselect any values you want to keep.</p>}
        </section>
        <div className="onboarding-actions">
          <Action direction="back" primary={false} onClick={returnToFile}>Back</Action>
          <Action disabled={!importCount} onClick={() => startImport(getImportJobs(reviewAreas, included, false,
            [...included].some(id => id.startsWith('branding:') || id.startsWith('components:'))))}>
            Import {importCount} {importCount === 1 ? 'item' : 'items'}
          </Action>
        </div>
      </>}
      {step === 4 && <>
        <ImportProgress jobs={jobs} onReady={setProject} baseProject={jsonImportWorkspace?.project ?? emptyWorkspaceProject} />
        {importError && <p role="alert">{importError}</p>}
        <div className="onboarding-actions">
          {!project && <Action primary={false} direction="back" onClick={() => setStep(start === 'json' ? 3 : 2)}>Cancel import</Action>}
          <Action disabled={!project || finishing} onClick={() => void finishImport()}>{finishing ? 'Saving import…' : 'Go to Home'}</Action>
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
  { id: 'patterns', label: 'Patterns', icon: layers },
  { id: 'layouts', label: 'Layouts', icon: library },
  { id: 'library', label: 'Library', icon: library },
]
const reviewAreas = [
  { id: 'proposals', label: 'Proposals' },
  { id: 'completeness', label: 'Completeness' },
]
const workspaceRoutes = [...workspaceAreas, ...reviewAreas]

function workspaceLocation(hasWorkspace: boolean) {
  let hash = window.location.hash.split('?')[0] ?? ''
  const oldSetup = setupItems.find(step => step.area === 'foundations' && hash === `#foundations/setup/${step.id}`)
  if (oldSetup) hash = hasWorkspace ? oldSetup.href : `#home/setup/workspace/${oldSetup.id}`
  const legacyFoundation = /^#foundations\/([^/]+)\/dependencies(?:\/([^/]+))?$/.exec(hash)
  if (legacyFoundation) {
    const oldTarget = decodeDependencySection(legacyFoundation[2])
    const delimiter = oldTarget?.indexOf(':') ?? -1
    hash = oldTarget && delimiter > 0
      ? foundationEditorHref(oldTarget.slice(0, delimiter) as FoundationAssetKind, oldTarget.slice(delimiter + 1))
      : '#foundations/' + legacyFoundation[1]
  }
  const [id, item, view, section] = hash.slice(1).split('/')
  if (id === 'foundations' && item === 'breakpoints') {
    return { area: workspaceAreas.find(area => area.id === 'foundations')!, item: undefined, view: undefined, section: undefined }
  }
  if (id === 'foundations' && (item === 'spacing' || item === 'sizes' || item === 'radii')) {
    return { area: workspaceAreas.find(area => area.id === 'foundations')!, item: 'dimensions',
      view: dimensionLabels[item].toLowerCase(), section: view }
  }
  return { area: workspaceRoutes.find(area => area.id === id) ?? homeArea, item, view, section }
}

const componentViews = [
  { id: 'overview', label: 'Overview' },
  { id: 'configure', label: 'Configure' },
  { id: 'docs', label: 'Docs' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'dependencies', label: 'Dependencies' },
]

function rememberedComponentView(id: string) {
  try { return sessionStorage.getItem(`polaris.component-view.${id}`) } catch { return null }
}

const areaDescriptions = {
  foundations: 'Browse the foundations in this workspace.',
  patterns: 'Browse the reusable patterns in this workspace.',
  layouts: 'Browse the reusable layouts in this workspace.',
  components: 'Browse the reusable components in this workspace.',
  library: 'Browse the components, patterns, and layouts that make up this workspace.',
  proposals: 'Review published open decisions and suggest changes in Colours Docs.',
  completeness: 'Review which components have accessibility guidance in their latest saved version.',
}

export function WorkspaceHome({ navigator, workspace, workspaceSaved, replayOnboarding, onSaveWorkspace, onDefineWorkspace,
  onImportJson, returnToImport, onImportDialogOpened, onSignOut, onClearWorkspace }: {
  navigator: NavigatorProfile; workspace: WorkspaceDraft | undefined; workspaceSaved: boolean; replayOnboarding: boolean
  onSaveWorkspace: SaveWorkspace; onDefineWorkspace: () => void; onSignOut: () => void
  onClearWorkspace: (() => boolean) | undefined
  onImportJson: (reviewed: ReviewedJsonImport) => void; returnToImport: ReviewedJsonFile[] | undefined; onImportDialogOpened: () => void
}) {
  const title = useRef<HTMLHeadingElement>(null)
  const importDialog = useRef<HTMLDialogElement>(null)
  const hasWorkspace = Boolean(workspace)
  const [location, setLocation] = useState(() => workspaceLocation(hasWorkspace))
  const [deleteTarget, setDeleteTarget] = useState<string>()
  const [deleteFailed, setDeleteFailed] = useState(false)
  const [versionSelection, setVersionSelection] = useState<{ entityId: string; versionId: string }>()
  const setupItem = location.item === 'setup' ? setupItems.find((step): step is SetupAction =>
    step.area !== 'foundations' && step.area === location.area.id && step.id === location.view) : undefined
  const { area, item, view, section } = workspace || setupItem ? location
    : { area: homeArea, item: undefined, view: undefined, section: undefined }
  const typographyLibrary = area.id === 'library' && item === 'typography-doc'
  const iconsLibrary = area.id === 'library' && item === 'icons-doc'
  const brandingLibrary = area.id === 'library' && item === 'branding-doc'
  const libraryDocument = typographyLibrary || iconsLibrary || brandingLibrary || area.id === 'library' && item === 'colours-doc'
  const libraryFoundation = typographyLibrary ? 'Typography' : iconsLibrary ? 'Icons' : brandingLibrary ? 'Branding' : 'Colours'
  const isHome = area.id === 'home' && !setupItem
  const release = useMemo(() => workspace ? publishedFoundationState(workspace) : undefined, [workspace])
  const theme = useTheme()
  const publishedColourSettings = release?.colour?.settings
  const homeColourDraft = useMemo(() => isHome && workspace && !replayOnboarding ? readColourDraft(workspace) : undefined,
    [isHome, workspace, replayOnboarding])
  const docIssues = useMemo(() => {
    if (!isHome || !workspace || !release) return []
    const published = publishedColourDocs(release)
    const releasedIssues = published ? colourDocIssues(published, 'published') : []
    const working = workingColourDocs(workspace, homeColourDraft)
    if (!published && !working.docs && !workspace.colourHistory?.length) return []
    const workingIssues = colourDocIssues(working, homeColourDraft ? 'draft' : 'saved')
    const savedIsPublished = release.colour && workspace.colourHistory?.[0]?.savedAt === release.colour.savedAt
    return [...workingIssues.filter(issue => homeColourDraft || !savedIsPublished ||
      !releasedIssues.some(released => released.id === issue.id && released.status === issue.status)), ...releasedIssues]
  }, [isHome, workspace, homeColourDraft, release])
  const scan = useWorkspaceScan(isHome ? release?.project : undefined, isHome ? release?.bindings : undefined,
    isHome ? publishedColourSettings?.documentation : undefined, docIssues, isHome ? publishedColourSettings?.excludedPairs : undefined)
  const [healthArea, setHealthArea] = useState<string>()
  const findings = scan.result?.findings.filter(finding => !healthArea || finding.area === healthArea)
  const backgroundContrast = scan.result?.backgroundContrast
  const showContrast = backgroundContrast && (!healthArea || healthArea === 'colours') &&
    Boolean(backgroundContrast.passed || backgroundContrast.failures.length || backgroundContrast.unavailable)
  const setupComplete = firstTimeSetup(workspace).completed
  const needsAttention = isHome && (setupComplete || Boolean(findings?.length || healthArea || showContrast)) && <NeedsAttentionPanel
    findings={findings} area={scan.result?.areas.find(entry => entry.id === healthArea)?.label} onClearArea={() => setHealthArea(undefined)}
    scanning={scan.state === 'loading'} failed={scan.state === 'error'}
    contrastSummary={showContrast && <BackgroundContrastSummary summary={backgroundContrast} />} />
  const authoring = workspace?.project ?? emptyWorkspaceProject
  const project = area.id === 'foundations' ? authoring : release?.project ?? emptyWorkspaceProject
  const workspaceHeader = useRef<HTMLElement>(null)
  const content = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const header = workspaceHeader.current
    const shell = header?.parentElement
    const main = content.current
    if (!header || !shell || !main) return
    const updateHeaderSize = () => shell.style.setProperty('--workspace-header-size', `${header.getBoundingClientRect().height}px`)
    updateHeaderSize()
    const observer = new ResizeObserver(updateHeaderSize)
    observer.observe(header, { box: 'border-box' })
    const stopPinning = keepSidePanelsPinned(main, header)
    return () => {
      observer.disconnect()
      stopPinning()
    }
  }, [])
  useEffect(() => {
    if (!document.activeElement?.closest('.matrix-inspector')) title.current?.focus()
    function followHash() { setLocation(workspaceLocation(hasWorkspace)) }
    window.addEventListener('hashchange', followHash)
    return () => window.removeEventListener('hashchange', followHash)
  }, [hasWorkspace])
  useEffect(() => {
    if (!returnToImport || !importDialog.current) return
    importDialog.current.showModal()
    onImportDialogOpened()
  }, [returnToImport, onImportDialogOpened])
  useEffect(() => {
    const targetId = area.id === 'foundations' && !setupItem ? item === 'dimensions' || item === 'elevation' ? section : view ?? item : item
    const target = targetId && content.current?.querySelector<HTMLElement>(`[data-search-target="${CSS.escape(targetId)}"]`)
    if (target) target.focus()
  }, [area.id, item, view, section, setupItem])
  function navigate(id: string, entry?: SearchEntry) {
    const category = entry?.category
    const subpage = category === 'spacing' || category === 'sizes' || category === 'radii'
      ? `dimensions/${dimensionLabels[category].toLowerCase()}/` : category === 'elevation' ? 'elevation/levels/' : category ? category + '/' : ''
    window.location.hash = entry ? `${id}/${subpage}${encodeURIComponent(entry.id)}` : id
    setLocation(workspaceLocation(hasWorkspace))
    if (entry && area.id === id && item === encodeURIComponent(entry.id)) {
      content.current?.querySelector<HTMLElement>(`[data-search-target="${CSS.escape(item)}"]`)?.focus()
    }
  }
  const entities = Object.values(project.entities).filter(entity => entity !== undefined)
  const visibleEntities = entities.filter(entity => area.id === 'library' || area.id === entityAreas[entity.kind])
  const selectedEntity = !setupItem && !libraryDocument ? visibleEntities.find(entity => encodeURIComponent(entity.id) === item) : undefined
  const hasTextInputFamily = Boolean(project.entities[figmaTextInputId])
  useEffect(() => {
    if (area.id === 'components' && item === figmaFilterTagGroupId && workspace?.project.entities[figmaFilterTagGroupId]?.kind === 'pattern') {
      window.location.hash = `patterns/${figmaFilterTagGroupId}/${view === 'docs' || view === 'accessibility' ? view : 'configure'}`
    }
  }, [area.id, item, view, workspace])
  useEffect(() => {
    const variant = selectedEntity && legacyInputVariant(selectedEntity.id)
    if (hasTextInputFamily && variant && (area.id === 'components' || area.id === 'library') && (!view || view === 'editor')) {
      window.location.replace(`#components/${figmaTextInputId}/editor/${variant}`)
    }
  }, [area.id, hasTextInputFamily, selectedEntity, view])
  const componentEditor = workspace && release && area.id === 'components' && (selectedEntity?.kind === 'component' || item === 'new')
  const canDelete = workspace && selectedEntity && area.id === entityAreas[selectedEntity.kind]
  const compositionVersions = canDelete && selectedEntity.kind !== 'component'
    ? Object.values(project.versions).filter((entry): entry is Version => entry?.entityId === selectedEntity.id && entry.kind === selectedEntity.kind)
    : []
  const linkedVersion = view === 'dependencies' ? compositionVersions.find(entry => entry.id === decodeDependencySection(section)) : undefined
  const pickedVersion = linkedVersion || (versionSelection?.entityId === selectedEntity?.id &&
    compositionVersions.find(entry => entry.id === versionSelection?.versionId))
  const version = pickedVersion || (selectedEntity && (area.id === 'library' ? libraryVersion(project, selectedEntity) : currentVersion(project, selectedEntity)))
  const segmentedSetup = workspace && release && canDelete &&
    (selectedEntity.id === figmaSegmentId || selectedEntity.id === figmaSegmentedControlId)
    ? prepareSegmentedPattern(workspace.project, release.project.foundations, new Date().toISOString()) : undefined
  const configureSegmentedControl = segmentedSetup && workspace ? () => {
    if (onSaveWorkspace({ ...workspace, project: segmentedSetup }, 'Segment and Segmented Control configured')) {
      setVersionSelection(undefined)
      window.location.hash = `patterns/${figmaSegmentedControlId}/configure`
    }
  } : undefined
  const setupFilterTags = workspace && release && canDelete && (selectedEntity.id === figmaFilterTagId || selectedEntity.id === figmaFilterTagGroupId)
    ? configureFilterTagLibrary(workspace.project, release.project.foundations, new Date().toISOString()) : undefined
  const componentSetup = configureSegmentedControl ? { label: 'Set up Segmented Control', onClick: configureSegmentedControl }
    : workspace && setupFilterTags ? { label: 'Set up Filter Tags', onClick: () => {
      if (onSaveWorkspace({ ...workspace, project: setupFilterTags }, 'Filter Tag and Filter Tag Group configured') && item === figmaFilterTagGroupId) {
        window.location.hash = `patterns/${figmaFilterTagGroupId}/configure`
      }
    } } : undefined
  const deleteLabel = selectedEntity && `Delete ${selectedEntity.kind}`
  const deleteAction = canDelete && <button type="button" aria-haspopup="dialog" className="onboarding-button entity-delete-button"
    onClick={() => {
      setDeleteFailed(false)
      setDeleteTarget(selectedEntity.id)
    }}>{deleteLabel}</button>
  const deletion = canDelete && deleteTarget === selectedEntity.id ? entityDeletion(workspace.project, selectedEntity.id) : undefined
  const category = area.id === 'foundations' && item && !setupItem ? categories.find(key => key === item)
    ?? categories.find(key => key !== 'breakpoints' && Object.keys(project.foundations[key] ?? {}).some(token => encodeURIComponent(token) === item)) : undefined
  const coloursPage = workspace && category === 'colours'
  const typographyPage = workspace && category === 'typography'
  const dimensionsPage = workspace && area.id === 'foundations' && !setupItem && item === 'dimensions'
  const elevationPage = workspace && category === 'elevation'
  const brandingPage = workspace && area.id === 'foundations' && !setupItem && item === 'branding'
  const previousRoute = useRef(location)
  useEffect(() => {
    const previous = previousRoute.current
    previousRoute.current = location
    if (previous.area === area && previous.item === item && (libraryDocument || (view === 'docs' && previous.view === 'docs'))) return
    if (item) {
      if (!document.activeElement?.closest('.matrix-inspector') &&
        !content.current?.querySelector('[data-search-target="' + CSS.escape(area.id === 'foundations' ? view ?? item : item) + '"]')) title.current?.focus()
    } else if (previous.item) {
      const href = '#' + previous.area.id + '/' + previous.item
      const card = content.current?.querySelector<HTMLAnchorElement>('a.component-card[href="' + CSS.escape(href) + '"]')
      const destination = card ?? title.current
      destination?.focus()
    } else if (previous.area !== area) {
      const card = area.id === 'home' ? content.current?.querySelector<HTMLAnchorElement>(`.home-jump-in a[href="#${previous.area.id}"]`) : null
      const destination = card ?? title.current
      destination?.focus()
    }
  }, [location, area, item, view, libraryDocument])
  const selectedView = view ?? (selectedEntity ? rememberedComponentView(selectedEntity.id) : null)
  const libraryComponent = area.id === 'library' && selectedEntity?.kind === 'component'
  const availableViews = libraryComponent ? componentViews.filter(tab => tab.id !== 'configure') : componentViews
  const activeView = availableViews.find(tab => tab.id === selectedView)?.id ??
    (version?.kind === 'pattern' && version.presentation === 'filter-tag-group' && area.id !== 'library' ? 'configure' : 'overview')
  useEffect(() => {
    if (!selectedEntity || view !== activeView) return
    try { sessionStorage.setItem(`polaris.component-view.${selectedEntity.id}`, activeView) } catch { /* Keep the view in the URL. */ }
  }, [selectedEntity, activeView, view])
  const panelId = 'workspace-component-panel'
  const reactDownloadMenu = useReactAssetDownloadMenu(release && version && selectedEntity
    ? { project: release.project, version, entity: selectedEntity } : undefined, release)
  const entityHeader = selectedEntity ? {
    title: selectedEntity.name, id: 'workspace-home', titleRef: title,
    ancestors: [{ label: area.label, href: '#' + area.id }],
    ...(canDelete && !componentEditor ? { control: <div className="entity-header-controls">
      <VersionPicker label="Version" heading={`${selectedEntity.name} versions`} versions={savedVersionOptions(compositionVersions)}
        selected={version?.id ?? ''} disabled={!compositionVersions.length}
        onChange={versionId => {
          if (activeView === 'dependencies') window.location.hash = entityDependencyHref(selectedEntity.kind, selectedEntity.id, versionId)
          else setVersionSelection({ entityId: selectedEntity.id, versionId })
        }} />
      {deleteAction}
    </div> } : {}),
    ...(libraryComponent ? { secondary: { label: 'Open editor', href: '#components/' + item } } : {}),
    ...(version && !componentEditor && activeView !== 'configure' && workspace && release
      ? { primary: reactDownloadMenu } : {}),
    ...(componentSetup && !componentEditor ? (version ? { secondary: componentSetup } : { primary: componentSetup }) : {}),
    ...((version || selectedEntity.figmaDraft) ? {
      ...(version ? { version: version.number } : {}),
      ...(activeView === 'dependencies' ? { description: 'See what this asset uses and what uses it before making a change.' }
        : version ? { description: version.contract.intendedUse } : {}),
      tabs: {
        active: activeView, panelId, label: `${selectedEntity.name} views`,
        items: (version ? availableViews : availableViews.filter(tab => tab.id === 'overview' || tab.id === 'dependencies'))
          .map(tab => ({ ...tab, href: `#${area.id}/${item}/${tab.id}` })),
      },
    } : {}),
  } : undefined
  const workbench = !componentEditor && activeView === 'configure' && workspace && release && selectedEntity && version && entityHeader
    ? <ComponentWorkbench key={version.id} workspace={workspace} release={release} entity={selectedEntity} version={version}
        onSave={onSaveWorkspace} header={entityHeader} panelId={panelId} searchTarget={item} /> : null
  return <div className="onboarding workspace-shell">
    <header className="onboarding-header" ref={workspaceHeader}>
      <FloatingNavigation items={workspace ? workspaceAreas : [homeArea]} current={area.id} profile={navigator.name}
        workspace={workspace ? (workspace.madeBy ? `${workspace.name} by ${workspace.madeBy}` : workspace.name) : 'No workspace'} onNavigate={navigate} />
      <div className="workspace-global-actions">
        {workspace && <WorkspaceSearch project={project} workspaceName={workspace.name} onOpen={entry => navigate(entry.area, entry)} />}
        <UserMenu navigator={navigator} onSignOut={onSignOut} onClearWorkspace={onClearWorkspace} hasUnsavedChanges={Boolean(workspace && !workspaceSaved)} />
      </div>
    </header>
    <main className="onboarding-body" data-first-time-setup={area.id === 'home'
      ? (setupComplete ? 'complete' : 'outstanding') : undefined} aria-labelledby="workspace-home" ref={content}>
      {workspace && !workspaceSaved && <p role="status">{replayOnboarding
        ? 'This workspace is for the onboarding replay. It is available until you refresh or sign out.'
        : 'This browser could not save the workspace. It remains available in this tab.'}</p>}
      {isHome && Boolean(workspace?.tokenNameConflicts?.length) && <section className="onboarding-panel" aria-labelledby="token-name-conflicts">
        <h2 id="token-name-conflicts">Token names need review</h2>
        <p>These names refer to different values or mappings. Polaris kept each entry and its references.</p>
        <ul>{workspace?.tokenNameConflicts?.map(({ category, token, names, locations }) => <li key={category + ':' + token}>
          <strong>{token}</strong> <span>({locations.join(', ')})</span>
          {' · '}<a href={category === 'spacing' || category === 'sizes' || category === 'radii'
            ? '#foundations/dimensions/' + ({ spacing: 'spacing', sizes: 'size', radii: 'radius' }[category])
            : category === 'breakpoints' ? '#foundations'
              : '#foundations/' + (category === 'palettes' ? 'colours' : category)}>
            {category === 'palettes' ? 'Colours' : categoryNames[category]}
          </a>
          <ul>{names.map(name => <li key={name}><code>{name}</code></li>)}</ul>
        </li>)}</ul>
      </section>}
      {setupItem ? <SetupDestination key={setupItem.id} item={setupItem} workspace={workspace} onSave={onSaveWorkspace} titleRef={title}
        afterSave={setupItem.id === 'workspace' ? setupItems.find(step => step.area === 'foundations' && step.id === section)?.href : undefined} />
        : coloursPage ? <ColoursPage workspace={workspace} view={view ?? (item !== 'colours' ? item : undefined)}
          section={section} titleRef={title} onSave={onSaveWorkspace} persistDraft={!replayOnboarding} />
        : typographyPage ? <TypographyPage workspace={workspace} view={view ?? (item !== 'typography' ? item : undefined)}
          section={section} titleRef={title} onSave={onSaveWorkspace} persistDraft={!replayOnboarding} />
        : dimensionsPage ? <DimensionsPage workspace={workspace} view={view} section={section}
          titleRef={title} onSave={onSaveWorkspace} persistDraft={!replayOnboarding} />
        : elevationPage ? <ElevationPage workspace={workspace} view={view}
          section={section ?? (item !== 'elevation' ? item : view && !['levels', 'preview', 'docs', 'history'].includes(view) ? view : undefined)}
          titleRef={title} onSave={onSaveWorkspace} persistDraft={!replayOnboarding} />
        : brandingPage && release ? <BrandingPage workspace={workspace} release={release} view={view} section={section}
          titleRef={title} onSave={onSaveWorkspace} persistDraft={!replayOnboarding} />
        : libraryDocument ? <PageHeader title={libraryFoundation + ' documentation'} id="workspace-home" titleRef={title}
          description={'Read the ' + libraryFoundation + ' documentation for the current published version.'}
          ancestors={[{ label: 'Library', href: '#library' }]} />
        : componentEditor ? <DetailedComponentEditor key={selectedEntity?.id ?? 'new'} workspace={workspace} release={release}
          {...(selectedEntity ? { entity: selectedEntity } : {})} view={view} section={section}
          onSave={onSaveWorkspace} titleRef={title} persistDraft={!replayOnboarding} deleteAction={deleteAction}
          setupAction={componentSetup} />
        : category ? workspace && category === 'icons'
          ? <FoundationEditor key={category} workspace={workspace} view={view ?? (item !== 'icons' ? item : undefined)} section={section}
            onSave={onSaveWorkspace} titleRef={title} persistDraft={!replayOnboarding} />
          : <><PageHeader title={categoryNames[category]} id="workspace-home" titleRef={title}
              ancestors={[{ label: 'Foundations', href: '#foundations' }]} />
            <FoundationDetails foundations={project.foundations} category={category} /></>
        : entityHeader ? workbench ?? <PageHeader {...entityHeader} />
        : area.id === 'home' ? <PageHeader title="Home" id="workspace-home" titleRef={title}
          {...(workspace ? {
            description: 'Review your workspace foundations and browse the components, patterns, and layouts in your draft.',
            meta: workspace.madeBy ? `${workspace.name} by ${workspace.madeBy}` : workspace.name,
            tertiary: { label: 'Run scan', onClick: scan.run, disabled: scan.state === 'loading' },
            primary: { label: 'Import', onClick: () => importDialog.current?.showModal(), icon: layers, opensDialog: true },
          } : {
            description: 'Define a workspace to get started with your design system.',
            primary: { label: 'Define workspace', onClick: onDefineWorkspace, icon: arrowRight },
          })} />
          : <PageHeader title={area.label} id="workspace-home" titleRef={title}
            description={areaDescriptions[area.id as keyof typeof areaDescriptions]}
            {...(workspace && area.id === 'components' ? { primary: { label: 'Add component', href: '#components/new', icon: plus } } : {})}
            {...(reviewAreas.includes(area) ? { ancestors: [{ label: 'Home', href: '#home' }] } : {})} />}
      {!setupItem && area.id === 'home' && workspace && <HomeUsageStats project={project} totals={scan.result?.totals} scanState={scan.state} />}
      {isHome && <div className="home-content" data-setup-complete={setupComplete}>
        <FirstTimeSetupPanel workspace={workspace} />
        {setupComplete && needsAttention}
        <div className="home-side">
          <HealthByArea {...(scan.result ? { areas: scan.result.areas } : {})} scanning={scan.state === 'loading'}
            failed={scan.state === 'error'} {...(healthArea ? { selected: healthArea } : {})} onSelect={setHealthArea} />
          {workspace && <RecentVersionsPanel workspace={workspace} draft={homeColourDraft} />}
        </div>
        {!setupComplete && needsAttention}
      </div>}
      {isHome && workspace?.figmaImports?.length ? <section className="onboarding-panel" aria-labelledby="figma-imports-heading">
        <h2 id="figma-imports-heading">Figma imports</h2>
        {workspace.figmaImports.map((report, index) => <FigmaImportReport key={index} report={report} />)}
      </section> : null}
      {isHome && workspace && <HomeJumpIn />}
      {workspace && area.id === 'proposals' && <WorkspaceProposals docs={publishedColourSettings?.documentation} />}
      {workspace && area.id === 'completeness' && <WorkspaceCompleteness project={project} />}
      {!setupItem && !category && !dimensionsPage && !brandingPage && area.id === 'foundations' && <FoundationCards foundations={{
        ...project.foundations, elevation: { ...release?.project.foundations.elevation, ...project.foundations.elevation },
      }} bindings={workspace?.semanticColourBindings} release={release}
        dimensions={workspace?.dimensionsSettings}
        brandingSaved={Boolean(workspace?.brandingHistory?.length)}
        colourDraft={workspace && !replayOnboarding ? readColourDraft(workspace) : undefined} />}
      {selectedEntity && !componentEditor && !workbench && (activeView === 'dependencies' && workspace
        ? <section id={panelId} role="tabpanel" aria-labelledby={`${panelId}-dependencies`} tabIndex={0}>
          <EntityDependencyPanel {...{ workspace, version, section }} entity={selectedEntity} persistDraft={!replayOnboarding} />
        </section> : version ? <section className="onboarding-panel workspace-search-target" id={panelId} role="tabpanel"
        aria-labelledby={`${panelId}-${activeView}`} data-search-target={item} tabIndex={0}>
        {activeView === 'overview' && <><h2>Overview</h2><p>Purpose: {version.contract.purpose}</p></>}
        {activeView === 'docs' && <><h2>Behaviour</h2>{version.contract.behaviour.length
          ? <ul>{version.contract.behaviour.map(note => <li key={note}>{note}</li>)}</ul> : <p>No behaviour guidance yet.</p>}</>}
        {activeView === 'accessibility' && <><h2>Accessibility</h2>{version.contract.accessibility.length
          ? <ul>{version.contract.accessibility.map(note => <li key={note}>{note}</li>)}</ul> : <p>No accessibility guidance yet.</p>}</>}
      </section> : <section className="onboarding-panel" data-search-target={item} tabIndex={-1}>{selectedEntity.figmaDraft ? <>
        <h2>Figma draft</h2>
        <p>Review the imported design before defining its Polaris structure and behaviour.</p>
        <FigmaDraftDetails source={selectedEntity.figmaDraft} />
      </> : <p>No version details yet.</p>}</section>)}
      {libraryDocument && workspace && release && (typographyLibrary ? <PublishedTypographyDocs workspace={workspace} section={view} />
        : iconsLibrary ? <PublishedIconsDocs workspace={workspace} section={view} />
        : brandingLibrary ? release.branding ? <BrandingDocs branding={release.branding.branding}
            tokens={brandingTokens(release.project.foundations.colours, release.bindings)} section={view} />
          : <section className="onboarding-panel"><h2>No published branding yet</h2>
            <p>Branding documentation appears here after a version is published.</p></section>
        : <PublishedColoursDocs release={release} section={view} />)}
      {area.id === 'library' && !item && workspace && <section className="onboarding-panel">
        <h2>Foundation documentation</h2><p><a href={coloursLibraryDoc}>Colours documentation</a></p>
        <p><a href={typographyLibraryDoc}>Typography documentation</a></p>
        <p><a href={iconsLibraryDoc}>Icons documentation</a></p>
        <p><a href={brandingLibraryDoc}>Branding documentation</a></p>
      </section>}
      {!setupItem && !selectedEntity && !componentEditor && !libraryDocument && ['components','patterns','layouts','library'].includes(area.id) && (
        release && area.id === 'components' ? <ComponentsCatalogue release={release} mode={theme}
          entities={visibleEntities.filter(entity => !hasTextInputFamily || !legacyInputVariant(entity.id))} />
        : release && visibleEntities.length
        ? <ul className="catalogue-grid" aria-label={area.label}>{visibleEntities.filter(entity => !hasTextInputFamily || !legacyInputVariant(entity.id)).map(entity =>
          <EntityCard key={entity.id} release={release} entity={entity} mode={theme} library={area.id === 'library' && entity.kind === 'component'} />)}</ul>
        : <p>This workspace has no {area.id === 'library' ? 'library items' : area.id} yet.</p>)}
      {workspace && isHome && <WorkspaceImportDialog dialogRef={importDialog} workspace={workspace} initialFiles={returnToImport}
        onUpload={onImportJson} onImport={onSaveWorkspace} />}
      {workspace && selectedEntity && deletion && <TypographyDialog title={`${deleteLabel}?`}
        description={`This permanently deletes ${selectedEntity.name}, including its draft and all saved and published versions.`}
        onClose={() => setDeleteTarget(undefined)}>
        {deletion.users.length > 0 && <>
          <p>These entries use {selectedEntity.name} and will need their references fixed:</p>
          <ul>{deletion.users.map(user => <li key={user.id}>{user.name} ({user.kind})</li>)}</ul>
        </>}
        {deleteFailed && <p role="alert">Deletion could not be saved. Please try again.</p>}
        <form method="dialog" className="type-dialog-actions">
          <button type="submit" className="onboarding-button" autoFocus>Cancel</button>
          <button type="button" className="onboarding-button entity-delete-button" onClick={() => {
            if (!onSaveWorkspace({ ...workspace, project: deletion.project }, `${selectedEntity.name} deleted`, undefined, undefined,
              { requirePersistence: true })) {
              setDeleteFailed(true)
              return
            }
            setDeleteTarget(undefined)
            navigate(area.id)
          }}>{deleteLabel}</button>
        </form>
      </TypographyDialog>}
    </main>
  </div>
}
