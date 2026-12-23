import { decodeDependencySection, EntityDependencyPanel } from './asset-dependencies-panel.tsx'
import { draftDependencyId, entityDependencyHref } from '../domain/asset-dependencies.ts'
import { useReactAssetDownloadMenu, type ReactAssetExport } from './react-asset-download.ts'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react'
import { addComponentAxis, addInputContractProperty, availableComponentStates, changeComponentBinding, changeComponentCellDetails, changeVariantBehaviour,
  componentVariantBehaviours, configureInputVariant,
  changePersistentActiveState, componentCellKey, componentCellLabel, componentCells,
  changeInputOption, changeTagBehaviour, componentChecks, componentConsumers, componentParts, componentStateBehaviour, componentStateLabel, componentTypes, figmaIconButtonId,
  firstComponentCell, hasPersistentActiveState, makeComponentVersion, makeIconButtonVersion, makeLocalTextInput, makeTextInputFamily, selectedInputProperties,
  openComponent, publishedBindingOptions, removeComponentAxis, removeInputContractProperty, renameComponentAxis, resolvedComponentBindings, selectedComponentVersion,
  showsComponentFocus, variantComponentStates,
  type ComponentAxis, type ComponentCell, type ComponentCellDetails, type ComponentCheck, type ComponentEditorSettings, type ComponentEditScope,
  type ComponentType } from '../domain/component-editor.ts'
import { compositionReactDownload } from './composition-download.ts'
import { describeTypography, type PropertyValue } from '../domain/foundations.ts'
import { elevationName, orderedElevationEntries } from '../domain/elevation.ts'
import { typeStyleOptionLabel } from '../domain/typography.ts'
import { buttonAccessibleName, buttonBindingRule, buttonColourOptions, buttonDimensions, buttonDimensionValue, buttonFields, buttonIconVisible,
  buttonLabel, buttonPartEnabled, isButtonContract } from '../domain/button-contract.ts'
import type { ComponentVersion, Entity } from '../domain/project.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { FigmaDraftDetails } from './figma-draft-details.tsx'
import { makeSegmentVersion } from '../domain/segmented-pattern.ts'
import { figmaFilterTagId, tagBehaviour } from '../domain/filter-tag-design.ts'
import { mappedFigmaComponentDraft } from '../domain/figma-component-types.ts'
import { figmaInputVersion, figmaTextInputId, inputBehaviourPart, inputFormatChoices, inputOptions, inputOptionKeys, inputOptionValue, inputVariantSources,
  keyboardEventShortcut, parseInputShortcut, textInputFormat, type InputContractProperty, type InputFormat, type InputOption } from '../domain/text-input-design.ts'
import { NumberInput, SelectControl, TextArea, TextInput, SelectInput } from './form-fields.tsx'
import { IconButton } from './icon-button.tsx'
import pencil from './assets/icon-pencil.svg'
import trash from './assets/icon-trash.svg'
import zoomOut from './assets/number-input-minus.svg'
import zoomIn from './assets/number-input-plus.svg'
import selectLayers from './assets/select-layers.svg'
import { Switch } from './switch.tsx'
import { SegmentedControl } from './segmented-control.tsx'
import { configuredFilterTagDraftKey, readComponentDraft, writeComponentDraft, type ComponentWorkingDraft, type SaveWorkspace } from './preview-session.ts'
import { TypographyDialog } from './typography-components.tsx'
import { VersionHistory } from './version-history.tsx'
import { VersionIssues } from './version-issues.tsx'
import { formatHistoryDate, type HistoryVersion } from './history-components.tsx'
import type { DocsDownload } from './docs-template.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import { appearanceLabels, ComponentChecksList, ComponentEditorRow, ComponentVersionField,
  EditorOptionGroup, EditorPanel, InteractiveComponentPreview, VariantMatrix, type FoundationRelease, type PreviewMode } from './component-editor-controls.tsx'
import { ComponentDocs, ComponentManualChecks, componentHistoryChanges } from './component-editor-details.tsx'
import { behaviourDefinitions, componentTypeDefinitions, type ComponentBehaviour, type ComponentBehaviours } from '../domain/component-states.ts'
import { additionalComponentTypes } from './component-family-preview.tsx'

const tabs = ['Editor', 'Docs', 'Accessibility', 'Code', 'Dependencies', 'History'] as const
const groups = ['Bindings', 'Component', 'Documentation', 'Accessibility']
const criteria = [
  { label: '1.4.3 Contrast (minimum)', check: 'Label on fill' },
  { label: '1.4.11 Non-text contrast', check: 'Icon on fill' },
  { label: 'Boundary contrast', check: 'Boundary on surface' },
  { label: '2.4.7 Focus visible', check: 'Focus ring on surface' },
  { label: '2.5.8 Target size (minimum)', check: 'Target height' },
  { label: '2.1.1 Keyboard', check: 'Keyboard' },
  { label: '4.1.2 Name, role, value', check: 'Name, role, value' },
]
const axisLabel = { sizes: 'size', variants: 'variant', states: 'state' } as const
const fallbackParts = { focus: 'outlineColor', shadow: 'boxShadow', border: 'borderColor' } as const
const zoomLimits = { min: 75, max: 150, step: 25 }

function itemLabel(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, letter => letter.toUpperCase())
}

function bindingKind(key: string, value: PropertyValue | undefined, version: ComponentVersion): PropertyValue['kind'] {
  if (value && value.kind !== 'text') return value.kind
  const style = Object.entries(version.structure.styles).find(([, property]) => property === key)?.[0]
  if (version.structure.presentation === 'text-input') {
    if (['labelType', 'valueType', 'helperType'].includes(key)) return 'typography'
    if (['surface', 'disabledSurface', 'hoverSurface', 'ink', 'mutedInk', 'disabledInk', 'errorInk', 'border',
      'hoverBorder', 'disabledBorder', 'focusBorder', 'errorBorder', 'shortcutSurface', 'shortcutBorder'].includes(key)) return 'colours'
  }
  if (version.structure.presentation === 'filter-tag' || version.structure.presentation === 'filter-tag-group') {
    if (['labelType', 'countType', 'bodyType'].includes(key)) return 'typography'
    if (['surface', 'inverseFill', 'pressedFill', 'disabledFill', 'ink', 'primaryInk', 'inverseInk', 'brandInk', 'disabledInk', 'brandBorder', 'strongBorder'].includes(key)) return 'colours'
    if (['padding', 'innerGap', 'tagGap', 'headerGap'].includes(key)) return 'spacing'
  }
  if (version.structure.presentation === 'segment') {
    if (key === 'typeStyle') return 'typography'
    if (['selectedFill', 'hoverFill', 'selectedColour', 'hoverBorder'].includes(key)) return 'colours'
  }
  if (key === 'focus' || key === 'border' || key === 'iconColour' || style?.endsWith('Color') || style === 'color') return 'colours'
  if (key === 'shadow' || style === 'boxShadow') return 'elevation'
  if (style === 'borderRadius') return 'radii'
  if (style?.startsWith('padding') || style === 'gap') return 'spacing'
  if (style && /width|height/i.test(style)) return 'sizes'
  return 'text'
}

export function DetailedComponentEditor({ workspace, release, entity, view, section, onSave, titleRef, persistDraft, deleteAction, setupAction }: {
  workspace: WorkspaceDraft; release: FoundationRelease; entity?: Entity; view: string | undefined; section: string | undefined
  onSave: SaveWorkspace; titleRef: Ref<HTMLHeadingElement>; persistDraft: boolean; deleteAction: ReactNode
  setupAction: { label: string; onClick: () => void } | undefined
}) {
  const key = entity?.id ?? 'new'
  const route = '#components/' + encodeURIComponent(key)
  const versions = Object.values(workspace.project.versions).filter((entry): entry is ComponentVersion =>
    entry?.kind === 'component' && entry.entityId === key).sort((a, b) => b.number.localeCompare(a.number, 'en', { numeric: true }))
  const [inputInitial] = useState(() => {
    if (key !== figmaTextInputId) return entity && figmaInputVersion(entity.id, release.project.foundations)
    const sources = Object.fromEntries(Object.entries(inputVariantSources).map(([variant, id]) => {
      const draft = persistDraft ? (readComponentDraft(workspace, id + '/configured') ?? readComponentDraft(workspace, id))?.version : undefined
      const saved = Object.values(workspace.project.versions).filter((entry): entry is ComponentVersion =>
        entry?.kind === 'component' && entry.entityId === id).sort((a, b) => b.number.localeCompare(a.number, 'en', { numeric: true }))[0]
      return [variant, draft ?? saved]
    }))
    return makeTextInputFamily(key, 'Component name', release.project.foundations, sources)
  })
  const configuredKey = inputInitial ? key + (key === figmaTextInputId ? '/variants' : '/configured') : configuredFilterTagDraftKey
  const configuredLabel = inputInitial ? entity!.name : 'Filter Tag'
  const [mappedInitial] = useState(() => entity && !inputInitial ? mappedFigmaComponentDraft(entity, release.project.foundations) : undefined)
  const [initial] = useState(() => entity?.id === figmaIconButtonId
    ? makeIconButtonVersion(entity.id, release.project.foundations)
    : inputInitial ?? mappedInitial ?? makeComponentVersion(entity?.id ?? 'component-' + crypto.randomUUID(), entity?.name ?? 'New component'))
  const [selected, setSelected] = useState(versions[0]?.id ?? '')
  const [draft, setDraft] = useState<ComponentWorkingDraft | undefined>(() => persistDraft ? readComponentDraft(workspace, key) : undefined)
  const [configuredDraft, setConfiguredDraft] = useState<ComponentWorkingDraft | undefined>(() => persistDraft && (inputInitial || key === figmaFilterTagId)
    ? readComponentDraft(workspace, configuredKey) : undefined)
  const [showEarlierDraft, setShowEarlierDraft] = useState(false)
  const [reviewedVersionId, setReviewedVersionId] = useState<string>()
  const configuredPresentation = inputInitial ? 'text-input' : key === figmaFilterTagId ? 'filter-tag' : undefined
  const isConfigured = (entry: ComponentVersion) => entry.structure.presentation === configuredPresentation &&
    (key !== figmaTextInputId || Boolean(entry.editor?.inputVariants))
  const configuredSaved = configuredPresentation && versions.find(isConfigured)
  const configured = configuredSaved || inputInitial
  const earlierDraft = configured && draft && (draft.earlierFilterTagDraft || !isConfigured(draft.version)) ? draft : undefined
  const splitDrafts = Boolean(configured && (earlierDraft || configuredDraft || (inputInitial && !configuredSaved && versions.length && !draft)))
  const editingEarlierDraft = Boolean(earlierDraft && showEarlierDraft)
  const useConfiguredDraft = splitDrafts && !editingEarlierDraft
  const keptDraft = splitDrafts && Boolean(reviewedVersionId)
  const saved = useConfiguredDraft ? versions.find(version => version.id === reviewedVersionId) ?? configured!
    : versions.find(version => version.id === selected) ?? versions[0] ?? initial
  const activeDraft = keptDraft ? undefined : useConfiguredDraft ? configuredDraft : draft
  const unclassified = Boolean(entity?.figmaDraft && !activeDraft && !versions.length && !inputInitial && !mappedInitial)
  const draftOptions = splitDrafts ? [
    ...(configuredDraft || !configuredSaved ? [{ id: 'configured-draft', label: configuredLabel + ' working draft', status: 'Draft' as const,
      meta: configuredDraft ? 'Unsaved changes' : 'Ready to edit' }] : []),
    ...(earlierDraft ? [{ id: 'earlier-draft', label: 'Earlier working draft', status: 'Draft' as const, meta: 'Unsaved changes' }] : []),
  ] : undefined
  const selectedDraft = splitDrafts && !keptDraft ? useConfiguredDraft
    ? configuredDraft || !configuredSaved ? 'configured-draft' : undefined
    : activeDraft ? 'earlier-draft' : undefined : undefined
  const [draftStored, setDraftStored] = useState(true)
  const version = activeDraft?.version ?? saved
  const name = activeDraft?.name ?? entity?.name ?? 'New component'
  const settings = openComponent(version)
  const [selection, setSelection] = useState<ComponentCell>(() => firstComponentCell(settings))
  const [editScope, setEditScope] = useState<ComponentEditScope>('cell')
  const cells = componentCells(settings)
  const cell = cells.find(item => componentCellKey(item) === componentCellKey(selection))
    ?? cells.find(item => item.variant === selection.variant && item.size === selection.size) ?? firstComponentCell(settings)
  const [mode, setMode] = useState<PreviewMode>('light')
  const [measure, setMeasure] = useState(false)
  useEffect(() => {
    if (!section || !version.editor?.inputVariants?.[section]) return
    const state = variantComponentStates(openComponent(version), section)[0]
    if (state) {
      setSelection(previous => ({ ...previous, variant: section, state }))
    }
  }, [section])
  const [zoom, setZoom] = useState(100)
  const [expandedPartKey, setExpandedPartKey] = useState<string>()
  const [fixTarget, setFixTarget] = useState<NonNullable<ComponentCheck['fix']>>()
  const inlineSettings = useRef<HTMLDivElement>(null)
  const addInputPropertyButton = useRef<HTMLButtonElement>(null)
  const [criterion, setCriterion] = useState(criteria[0]!.check)
  const [modal, setModal] = useState<{ kind: 'axis'; axis: ComponentAxis } | { kind: 'property' | 'part' | 'warning' }
    | { kind: 'removeAxis' | 'renameAxis'; axis: ComponentAxis; value: string }
    | { kind: 'renameComponent' }
    | { kind: 'publish' | 'restore' | 'switch'; version: ComponentVersion } | { kind: 'type'; type: ComponentType }>()
  const [dialogError, setDialogError] = useState('')
  const [customProperty, setCustomProperty] = useState(false)
  const [persistentActive, setPersistentActive] = useState(false)
  const [variantBehaviours, setVariantBehaviours] = useState<ComponentBehaviours>({})
  const choosingState = (modal?.kind === 'axis' || modal?.kind === 'renameAxis') && modal.axis === 'states'
  const editingButtonVariant = (modal?.kind === 'axis' || modal?.kind === 'renameAxis') && modal.axis === 'variants' && settings.type === 'Button'
  const editingVariant = (modal?.kind === 'axis' || modal?.kind === 'renameAxis') && modal.axis === 'variants'
  const behaviourOptions: readonly ComponentBehaviour[] = componentTypeDefinitions[settings.type].behaviours
  const stateOptions = choosingState ? availableComponentStates(settings, modal.kind === 'renameAxis' ? modal.value : undefined,
    modal.kind === 'axis' ? cell.variant : undefined) : []
  const panelId = useId()
  const docsDownload = useRef<DocsDownload>(null)
  const tab = tabs.find(tab => tab.toLowerCase() === view) ?? 'Editor'
  const tabId = tab.toLowerCase()
  const dependencyId = tab === 'Dependencies' ? decodeDependencySection(section) : undefined
  const dependencyVersion = versions.find(item => item.id === dependencyId)
  const linkedDraft = dependencyId === draftDependencyId(key) ? draft
    : dependencyId === draftDependencyId(configuredKey) ? configuredDraft : undefined
  useEffect(() => {
    if (!fixTarget || tab !== 'Editor' || !inlineSettings.current) return
    const settings = inlineSettings.current
    const field = fixTarget.reason ? settings.querySelector('[data-fix-reason]')
      : fixTarget.property ? settings.querySelector('[data-binding-editor="' + CSS.escape(fixTarget.property) + '"]') : null
    const controls = field?.querySelectorAll<HTMLElement>(
      'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [role="combobox"]:not(:disabled), [role="switch"]:not(:disabled)')
    const control = Array.from(controls ?? []).find(element => element.getClientRects().length > 0 && !element.hasAttribute('aria-hidden'))
      ?? settings.querySelector<HTMLElement>('[role="switch"]:not(:disabled), .doc-add, [role="group"] button')
    if (control) {
      control.scrollIntoView({ block: 'nearest' })
      control.focus({ preventScroll: true })
    }
    setFixTarget(undefined)
  }, [fixTarget, tab])
  const current = selectedComponentVersion(version, cell)
  const cssFindings = version.cssImport?.findings.filter(finding => {
    if (!finding.property || !finding.state) return true
    const value = selectedComponentVersion(version, { ...cell, state: finding.state }).properties[finding.property]
    return !value || value.kind === 'text' && !value.value
  })
  const inputFormat = current.structure.presentation === 'text-input' && textInputFormat(current)
  const cellSettings = openComponent(current)
  const part = cellSettings.parts.find(item => item.id === expandedPartKey) ?? cellSettings.parts[0]!
  const inputProperties = inputFormat ? selectedInputProperties(settings, cell.variant, inputFormat) : []
  const removedCustomInputProperties = settings.removedInputCustomProperties?.[cell.variant] ?? []
  const availableInputProperties: readonly InputContractProperty[] = inputFormat
    ? [...(settings.inputVariants ? ['inputFormat' as const] : []), ...inputOptionKeys(inputFormat)]
      .filter(property => !inputProperties.includes(property)) : []
  const addingInputProperty = modal?.kind === 'property' && part.id === inputBehaviourPart && Boolean(inputFormat)
  const button = isButtonContract(current) ? buttonFields(current) : undefined
  const values = resolvedComponentBindings(current, release.project.foundations, release.bindings, mode)
  const dimensions = button ? buttonDimensions(current) : []
  const showButtonIcon = Boolean(button && buttonIconVisible(current))
  const labelHidden = Boolean(button && !buttonPartEnabled(current, 'label'))
  const showAccessibleName = labelHidden || (showButtonIcon && !buttonLabel(current, values).trim())
  const checks = useMemo(() => new Map(componentCells(openComponent(version)).map(item =>
    [componentCellKey(item), componentChecks(version, item, release.project.foundations, release.bindings,
      release.project.iconDetails, release.darkElevation)])), [version, release])
  const selectedChecks = checks.get(componentCellKey(cell)) ?? []
  const currentIssues = summarizeComponentChecks(cells.flatMap(item => checks.get(componentCellKey(item)) ?? []))
  const duplicateName = Object.values(workspace.project.entities).some(item =>
    item?.kind === 'component' && item.id !== version.entityId && item.name.toLowerCase() === name.trim().toLowerCase())
  const publishingIssues = useMemo(() => modal?.kind === 'publish' ? summarizeComponentChecks(
    componentCells(openComponent(modal.version)).flatMap(item =>
      componentChecks(modal.version, item, release.project.foundations, release.bindings, release.project.iconDetails, release.darkElevation)),
  ) : [], [modal, release])
  const warning = selectedChecks.find(check => check.result === 'warning' && check.signature)
  const consumers = useMemo(() => componentConsumers(workspace.project, version.entityId), [workspace.project, version.entityId])
  const dirty = Boolean(activeDraft)
  const published = versions.filter(item => item.publishedAt).sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!))
  const versionRows: HistoryVersion[] = versions.map(item => ({ id: item.id, label: 'v' + item.number,
    status: item.publishedAt ? 'Published' : 'Saved', current: item === published[0],
    ...(item.savedAt ? { date: formatHistoryDate(item.publishedAt ?? item.savedAt) } : {}) }))
  if (splitDrafts) {
    if (configuredDraft) versionRows.unshift({ id: 'draft', label: configuredLabel + ' working draft', status: 'Unsaved' })
    if (earlierDraft) versionRows.unshift({ id: 'earlier-draft', label: 'Earlier working draft', status: 'Unsaved' })
  } else if (draft) versionRows.unshift({ id: 'draft', label: 'Working draft', status: 'Unsaved' })
  const exportTarget = useMemo<ReactAssetExport>(() => {
    const source = dependencyVersion ?? linkedDraft?.version ?? version
    const sourceCell = source === version ? cell : firstComponentCell(openComponent(source))
    const family = Boolean(source.editor?.inputVariants)
    const exportStates = family || Boolean(source.cssImport && !source.structure.presentation)
    const selectedCell = exportStates ? source : selectedComponentVersion(source, sourceCell)
    const candidate = !family && selectedCell.structure.presentation === 'text-input' ? { ...selectedCell, properties: { ...selectedCell.properties,
      inputState: { kind: 'text' as const, value: componentStateBehaviour(openComponent(source), sourceCell.state) } } } : selectedCell
    const id = candidate.id || 'component-preview'
    const targetEntity = { id: candidate.entityId, name: linkedDraft?.name ?? (dependencyVersion ? entity?.name ?? name : name), kind: 'component' } as const
    const targetVersion = { ...candidate, id }
    return { project: { ...release.project, entities: { ...release.project.entities, [candidate.entityId]: targetEntity },
      versions: { ...release.project.versions, [id]: targetVersion } },
    version: targetVersion, entity: targetEntity, ...(exportStates ? { inputCell: sourceCell } : {}) }
  }, [version, cell, release, name, dependencyVersion, linkedDraft, entity?.name])
  const reactDownloadMenu = useReactAssetDownloadMenu(exportTarget, release,
    unclassified ? 'Choose a component type before exporting.' : undefined)
  const download = useMemo(() => {
    try {
      return compositionReactDownload(exportTarget.project, exportTarget.version, exportTarget.entity, release.bindings,
        release.darkElevation, undefined, undefined, exportTarget.inputCell)
    } catch { return undefined }
  }, [exportTarget, release])

  function update(next: ComponentWorkingDraft | undefined) {
    if (keptDraft) return
    if (next && editingEarlierDraft && key === figmaFilterTagId) next = { ...next, earlierFilterTagDraft: true }
    if (useConfiguredDraft) setConfiguredDraft(next)
    else setDraft(next)
    if (persistDraft) setDraftStored(writeComponentDraft(workspace, useConfiguredDraft ? configuredKey : key, next))
  }
  function revise(next: ComponentVersion) { update({ version: next, name }) }
  function reviseSettings(next: ComponentEditorSettings) { revise({ ...version, editor: next }) }
  function reviseCellDetails(next: ComponentCellDetails) { revise(changeComponentCellDetails(version, cell, next, editScope)) }
  function selectCell(next: ComponentCell) {
    setSelection(next)
  }
  function openCheckFix(target: NonNullable<ComponentCheck['fix']>) {
    if (keptDraft) return
    setExpandedPartKey(target.partId)
    if (target.mode) {
      setMode(target.mode)
    }
    setFixTarget({ ...target })
    if (tab !== 'Editor') window.location.hash = route + '/editor'
  }
  function bind(property: string, value: PropertyValue) {
    const field = !button && fallbackParts[property as keyof typeof fallbackParts]
    const base = field && !version.structure.styles[field]
      ? { ...version, structure: { ...version.structure, styles: { ...version.structure.styles, [field]: property } },
        properties: { ...version.properties, [property]: version.properties[property] ?? { kind: 'text' as const, value: '' } } } : version
    revise(changeComponentBinding(base, cell, property, value, editScope))
  }
  function save() {
    if (!dirty && saved.id) return
    const { publishedAt: _published, ...working } = version
    const newest = versions[0]?.number.split('.').map(Number)
    const number = newest ? (newest[0] || 1) + '.' + ((newest[1] || 0) + 1) : '1.0'
    const next = { ...working, id: crypto.randomUUID(), number, savedAt: new Date().toISOString() }
    if (next.structure.presentation === 'filter-tag') next.editor = openComponent(version)
    const record: Entity = { ...entity, id: next.entityId, name: name.trim() || 'Untitled component', kind: 'component' }
    if (onSave({ ...workspace, project: { ...workspace.project, entities: { ...workspace.project.entities, [record.id]: record },
      versions: { ...workspace.project.versions, [next.id]: next } } }, 'Component version saved')) {
      update(undefined)
      setSelected(next.id)
      if (key === 'new') window.location.hash = 'components/' + encodeURIComponent(record.id)
    }
  }
  function open(next: typeof modal) {
    setDialogError('')
    setCustomProperty(false)
    setPersistentActive(next?.kind === 'renameAxis' && next.axis === 'variants' && hasPersistentActiveState(settings, next.value))
    if ((next?.kind === 'renameAxis' || next?.kind === 'axis') && next.axis === 'variants') {
      setVariantBehaviours(componentVariantBehaviours(settings, next.kind === 'renameAxis' ? next.value : cell.variant))
    }
    setModal(next)
  }
  function selectVersion(next: ComponentVersion) {
    setSelected(next.id)
    setSelection(firstComponentCell(openComponent(next)))
    setEditScope('cell')
    update(undefined)
  }
  function viewEarlierDraft(show: boolean) {
    const target = show ? earlierDraft?.version : configuredDraft?.version ?? configured
    if (!target) return
    setShowEarlierDraft(show)
    setReviewedVersionId(undefined)
    setSelection(firstComponentCell(openComponent(target)))
    setEditScope('cell')
    setExpandedPartKey(undefined)
  }
  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!modal) return
    const data = new FormData(event.currentTarget)
    const label = String(data.get('label') ?? '').trim()
    if (choosingState && !stateOptions.some(state => state === label)) { setDialogError('Choose an available state.'); return }
    if (modal.kind === 'axis') {
      const next = addComponentAxis(version, cell, modal.axis, label, editingButtonVariant ? { persistentActive } : undefined)
      if (next === version) { setDialogError('Enter a unique name.'); return }
      revise(editingVariant ? behaviourOptions.reduce((draft, behaviour) => variantBehaviours[behaviour] ===
        componentVariantBehaviours(openComponent(draft), label)[behaviour] ? draft
        : changeVariantBehaviour(draft, label, behaviour, Boolean(variantBehaviours[behaviour])), next) : next)
      const nextCell = { ...cell, [axisLabel[modal.axis]]: label }
      const nextSettings = openComponent(next)
      const states = variantComponentStates(nextSettings, nextCell.variant)
      const eligible = modal.axis === 'states' && !states.includes(label)
        ? nextSettings.variants.find(variant => variantComponentStates(nextSettings, variant).includes(label)) : undefined
      selectCell(eligible ? { ...nextCell, variant: eligible } : { ...nextCell, state: states.includes(nextCell.state) ? nextCell.state : states[0]! })
    } else if (modal.kind === 'renameAxis') {
      let next = version
      if (label !== modal.value) {
        next = renameComponentAxis(version, modal.axis, modal.value, label)
        if (next === version) { setDialogError('Enter a unique name.'); return }
        const field = axisLabel[modal.axis]
        if (cell[field] === modal.value) setSelection({ ...cell, [field]: label })
      }
      if (editingButtonVariant) next = changePersistentActiveState(next, label, persistentActive)
      if (editingVariant) for (const behaviour of behaviourOptions) {
        const enabled = Boolean(variantBehaviours[behaviour])
        if (enabled !== Boolean(componentVariantBehaviours(openComponent(next), label)[behaviour])) next = changeVariantBehaviour(next, label, behaviour, enabled)
      }
      if (next !== version) revise(next)
    } else if (modal.kind === 'renameComponent') {
      if (!label) { setDialogError('Enter a component name.'); return }
      if (label !== name) update({ name: label, version })
    } else if (modal.kind === 'removeAxis') {
      const next = removeComponentAxis(version, modal.axis, modal.value)
      if (next === version) return
      const field = axisLabel[modal.axis]
      if (cell[field] === modal.value) {
        const nextSettings = openComponent(next)
        const remaining = nextSettings[modal.axis]
        const index = Math.min(settings[modal.axis].indexOf(modal.value), remaining.length - 1)
        const nextCell = { ...cell, [field]: remaining[index]! }
        const states = variantComponentStates(nextSettings, nextCell.variant)
        selectCell({ ...nextCell, state: states.includes(nextCell.state) ? nextCell.state : states[0]! })
      }
      revise(next)
    } else if (modal.kind === 'part') {
      if (!label || settings.parts.some(part => part.label.toLowerCase() === label.toLowerCase())) { setDialogError('Enter a unique part name.'); return }
      const id = 'part-' + crypto.randomUUID()
      reviseSettings({ ...settings, parts: [...settings.parts, { id, label, properties: [] }] })
      setExpandedPartKey(id)
    } else if (modal.kind === 'property') {
      if (addingInputProperty && !customProperty) {
        const property = [...availableInputProperties, ...removedCustomInputProperties].find(item => item === data.get('inputProperty'))
        if (!property) { setDialogError('Choose a property.'); return }
        revise(addInputContractProperty(version, cell, property))
        setModal(undefined)
        return
      }
      if (!label || Object.hasOwn(version.properties, label) || settings.parts.some(item => item.properties.includes(label)) ||
        (addingInputProperty && (label === 'inputFormat' || Object.hasOwn(inputOptions, label)))) {
        setDialogError('Enter a unique property name.'); return
      }
      const kind = String(data.get('kind')) as 'text' | 'boolean' | 'choice' | 'icon'
      const options = String(data.get('options') ?? '').split(',').map(value => value.trim()).filter(Boolean)
      if (kind === 'choice' && !options.length) { setDialogError('Enter at least one option.'); return }
      const next = { ...version, editor: { ...settings, custom: [...(settings.custom ?? []), { name: label, kind, options }],
        parts: settings.parts.map(item => item.id === part.id ? { ...item, properties: [...item.properties, label] } : item),
      } }
      revise(changeComponentBinding(next, cell, label, { kind: 'text', value: kind === 'boolean' ? 'false' : options[0] ?? '' }, editScope))
    } else if (modal.kind === 'warning' && warning?.signature) {
      if (!label) { setDialogError('Enter a reason for accepting this warning.'); return }
      reviseSettings({ ...settings, accepted: { ...settings.accepted, [warning.id]: { signature: warning.signature, reason: label } } })
    } else if (modal.kind === 'switch') selectVersion(modal.version)
    else if (modal.kind === 'restore') {
      selectCell(firstComponentCell(openComponent(modal.version)))
      revise(modal.version)
    } else if (modal.kind === 'publish') {
      const next = { ...modal.version, publishedAt: new Date().toISOString() }
      if (!onSave({ ...workspace, project: { ...workspace.project, versions: { ...workspace.project.versions, [next.id]: next } } },
        'Component version published')) return
    } else if (modal.kind === 'type') {
      const template = modal.type === 'Segment' ? makeSegmentVersion(version.entityId, name, release.project.foundations)
        : modal.type === 'Text Input' ? makeLocalTextInput(version.entityId, name, release.project.foundations)
        : makeComponentVersion(version.entityId, name, modal.type)
      if (unclassified || template.structure.presentation || version.structure.presentation || additionalComponentTypes.has(modal.type) ||
        additionalComponentTypes.has(settings.type)) {
        const label = version.structure.content ? version.properties[version.structure.content] : undefined
        const next = { ...version, properties: { ...template.properties, ...(label?.kind === 'text' ? { label } : {}) },
          structure: template.structure, editor: { ...template.editor!, documentation: settings.documentation ?? {} },
          contract: { ...version.contract, purpose: template.contract.purpose } }
        selectCell(firstComponentCell(openComponent(next)))
        revise(next)
        setModal(undefined)
        return
      }
      const next = { ...version, structure: { ...version.structure, element: template.structure.element } }
      const parts = componentParts(modal.type, next).map(item => {
        const prior = settings.parts.find(part => part.id === item.id)
        return prior ? { ...prior, ...item, properties: [...new Set([...item.properties, ...prior.properties])] } : item
      })
      revise({ ...next, editor: { ...settings, type: modal.type, parts: [...parts, ...settings.parts.filter(part => !parts.some(item => item.id === part.id))] } })
    }
    setModal(undefined)
  }
  const editBinding = (property: string) => {
    const value = current.properties[property]
    const rule = button && buttonBindingRule(current, property)
    const kind = rule?.kind ?? bindingKind(property, value, version)
    const options = rule?.role ? buttonColourOptions(release.project.foundations, release.bindings, rule.role)
      : publishedBindingOptions(kind, release.project.foundations, release.bindings)
    if (kind === 'elevation' && release.elevation) {
      const rank = new Map(orderedElevationEntries(release.elevation.entries).map((entry, index) => [entry.id, index]))
      options.sort(([a], [b]) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity))
    }
    const custom = settings.custom?.find(item => item.name === property)
    const title = rule?.label ?? itemLabel(property)
    const enabled = custom?.options?.find(option => option.toLowerCase() === 'enabled')
    const disabled = custom?.options?.find(option => option.toLowerCase() === 'disabled')
    const isStatusChoice = custom?.kind === 'choice' && custom.options?.length === 2 && enabled !== undefined && disabled !== undefined
    if (property === 'showIcon' || custom?.kind === 'boolean' || isStatusChoice) {
      return <div className="component-binding-editor" key={property} data-binding-editor={property}>
        <Switch label={title} checked={values[property] === (isStatusChoice ? enabled : 'true')} onChange={next =>
          bind(property, { kind: 'text', value: isStatusChoice ? (next ? enabled : disabled) : String(next) })} />
      </div>
    }
    const raw = value?.kind === 'text'
    const dimension = dimensions.find(field => field.property === property)
    const tokenOnly = !dimension && Boolean(rule?.role || (rule && ['typography', 'spacing', 'radii'].includes(rule.kind)))
    const numeric = button && [button.focusOffset, button.focusWidth, button.outlineWidth].includes(property)
    const offset = numeric && property === button.focusOffset
    const defaultMeasure = offset ? 0 : property === button?.focusWidth ? 2 : 1
    const amount = Number.parseFloat(String(dimension ? buttonDimensionValue(current, values, dimension) : values[property] ?? ''))
    const canPick = kind !== 'text' && (options.length > 0 || Boolean(value && !raw))
    const tokenLabel = (token: string) => kind === 'elevation' ? elevationName(token, release.elevation?.entries)
      : kind === 'typography' ? typeStyleOptionLabel(release.typography, token) : tokenPath(token)
    return <div className="component-binding-editor" key={property} data-binding-editor={property}>
      {canPick && <SelectInput label={dimension ? title + ' token' : title} value={raw ? '' : value?.token ?? ''}
        onChange={event => {
          const token = event.currentTarget.value
          if (token) bind(property, { kind, token } as PropertyValue)
          else bind(property, { kind: 'text', value: dimension ? (Number.isFinite(amount) ? amount : dimension.fallback) + 'px'
            : tokenOnly ? '' : String(values[property] ?? '') })
        }}>
        <option value="" disabled={Boolean(rule?.role)}>{rule?.role ? (raw && value.value ? value.value : 'Choose a colour token')
          : dimension ? 'Custom value' : tokenOnly ? 'Use default' : 'Raw value'}</option>
        {!raw && value && !options.some(([id]) => id === value.token) && <option value={value.token}>{tokenLabel(value.token)} (current binding)</option>}
        {options.map(([id, value]) => <option key={id} value={id}>{kind === 'elevation' || kind === 'typography' ? tokenLabel(id)
          : `${tokenLabel(id)} · ${typeof value === 'object' ? describeTypography(value) : String(value)}`}</option>)}
      </SelectInput>}
      {tokenOnly && !options.length && <p className="component-note">{canPick ? '' : title + ' · '}
        {rule?.role && raw && value.value && !canPick ? value.value + '. ' : ''}Publish a matching Foundation token to bind this property.</p>}
      {numeric && <NumberInput label={title} error={undefined} unit="px"
        value={Number.isFinite(amount) ? amount : defaultMeasure} {...(!offset ? { min: property === button.focusWidth ? 1 : 0 } : {})}
        {...(offset ? { helper: '0 sits on the edge. Negative values move inward and positive values move outward.' } : {})}
        onValueChange={next => { if (next !== undefined) bind(property, { kind: 'text', value: next + 'px' }) }} />}
      {dimension && (raw || !value) && <NumberInput label={dimension.label} error={undefined} unit="px" min={0}
        value={Number.isFinite(amount) ? amount : dimension.fallback}
        onValueChange={next => { if (next !== undefined) bind(property, { kind: 'text', value: next + 'px' }) }} />}
      {!dimension && !tokenOnly && !numeric && (raw || !value) && (custom?.kind === 'choice' || custom?.kind === 'icon' || property === 'icon'
          ? <SelectInput label={title} value={String(values[property] ?? '')} onChange={event =>
            bind(property, { kind: 'text', value: event.currentTarget.value })}>
            <option value="">{button && property === 'icon' ? 'Choose an icon' : 'Default'}</option>
            {button && property === 'icon' && values[property] && !Object.hasOwn(release.project.foundations.icons ?? {}, values[property]!) &&
              <option value={values[property]}>{values[property]} (unavailable)</option>}
            {(custom?.kind === 'choice' ? custom.options ?? [] : Object.keys(release.project.foundations.icons ?? {}))
              .map(option => <option key={option}>{option}</option>)}
          </SelectInput>
          : <TextInput label={canPick ? title + ' value' : title} error={undefined}
            value={raw ? value.value : ''} onChange={event => bind(property, { kind: 'text', value: event.currentTarget.value })} />)}
    </div>
  }

  const usedBy = <><h3>Used by</h3>{consumers.length ? <ul className="component-dependencies">{consumers.map(item =>
    <li key={item.id}><a href={entityDependencyHref(item.kind, item.id)}>{item.name}</a> · {item.kind}</li>)}</ul>
    : <p className="component-note">No patterns or layouts reference this component yet.</p>}
    <a href={route + '/dependencies'}>View all dependencies</a></>
  const modeOptions = <SegmentedControl<PreviewMode> label="Appearance" value={mode} onChange={setMode}
    options={[{ label: appearanceLabels.light, value: 'light' }, { label: appearanceLabels.dark, value: 'dark' }]} />
  const selectedTitle = componentCellLabel(cell)
  const isButtonIcon = Boolean(button && part.id === 'icon')
  const isFocusPart = part.id === 'focus'
  const isSizeShape = Boolean(button && part.id === 'sizeShape')
  const partEnabled = isButtonIcon ? showButtonIcon : isFocusPart ? showsComponentFocus(cellSettings, cell.state) : part.status !== 'na'
  const isIconOnlyLabel = Boolean(showAccessibleName && part.id === 'label')
  const partProperties = inputFormat === 'password' ? part.properties.filter(property => property !== 'example')
    : inputFormat === 'search' ? part.properties.filter(property => !['labelType', 'error'].includes(property))
      : part.properties
  const visiblePartProperties = partProperties.filter(property =>
    !['showCounter', 'maxLength'].includes(property) &&
    (!['shortcutBorder', 'shortcutSurface'].includes(property) || inputFormat === 'search'))
  const inputPropertyRow = (property: string, label: string, control: ReactNode) =>
    <div key={property} className="component-input-property">
      {control}
      {!keptDraft && <IconButton label={'Remove ' + label} variant="tertiary" onClick={() => {
        addInputPropertyButton.current?.focus()
        revise(removeInputContractProperty(version, cell, property, release.project.foundations))
      }}><img src={trash} alt="" width={16} height={16} /></IconButton>}
    </div>
  const renderInputOption = (key: InputOption) => {
    if (!inputFormat) return null
    const spec = inputOptions[key]
    const read = (option: InputOption) => inputOptionValue(option, values[option], inputFormat)
    const value = read(key)
    const change = (next: string) => revise(changeInputOption(version, cell, key, next))
    return inputPropertyRow(key, spec.label, <div className="component-binding-editor" data-binding-editor={key}>
      {'toggle' in spec ? <Switch label={spec.label} checked={value === 'true'} onChange={next => change(String(next))} />
        : 'choices' in spec ? <SelectInput label={spec.label} value={value} onChange={event => change(event.currentTarget.value)}>
          {Object.entries(spec.choices).filter(([option]) => key !== 'autocomplete' || option === '' || option === 'off' ||
            (inputFormat === 'password') === option.endsWith('-password'))
            .map(([option, label]) => <option key={option} value={option}>{label}</option>)}
        </SelectInput>
        : 'number' in spec ? <NumberInput label={spec.label} error={undefined}
          value={value ? Number(value) : ''} min={key === 'maxRows' ? Number(read('minRows')) : 1} step={1}
          {...(key === 'minRows' ? { max: Number(read('maxRows')) } : {})}
          helper={key === 'maxLength' ? 'Leave blank for no limit.' : 'Applies when Growth behavior is set to Auto-grow.'}
          onValueChange={number => {
            if (number === undefined ? key === 'maxLength' : Number.isSafeInteger(number)) change(number === undefined ? '' : String(number))
          }} />
        : <TextInput label={spec.label} value={value} placeholder="Unassigned"
          helper="Press a key combination, type one such as Mod+K, or clear the field to unset it. Mod follows the platform."
          error={value.trim() && !parseInputShortcut(value) ? 'Enter a modifier and a letter, number, or function key.' : undefined}
          onChange={event => change(event.currentTarget.value)}
          onKeyDown={event => {
            const shortcut = parseInputShortcut(keyboardEventShortcut(event))
            if (!shortcut) return
            event.preventDefault()
            event.stopPropagation()
            change(shortcut.value)
          }} />}
    </div>)
  }
  const hasPublishedIcon = typeof values.icon === 'string' && Boolean(release.project.foundations.icons?.[values.icon])
  const partSettings = inputFormat && part.id === inputBehaviourPart ? <>
    <p className="component-note">These settings apply to every size and state of {cell.variant}.</p>
    {inputProperties.includes('inputFormat') && inputPropertyRow('inputFormat', 'Input type', <div className="component-binding-editor" data-binding-editor="inputFormat">
      <SelectInput label="Input type" value={inputFormat} onChange={event =>
        revise(configureInputVariant(version, cell.variant, event.currentTarget.value as InputFormat, release.project.foundations))}>
        {Object.entries(inputFormatChoices).map(([label, format]) => <option key={format} value={format}>{label}</option>)}
      </SelectInput>
    </div>)}
    {inputOptionKeys(inputFormat).filter(key => inputProperties.includes(key)).map(renderInputOption)}
    {part.properties.filter(property => !removedCustomInputProperties.includes(property))
      .map(property => inputPropertyRow(property, itemLabel(property), editBinding(property)))}
    <button ref={addInputPropertyButton} type="button" className="doc-add" onClick={() => open({ kind: 'property' })}>+ Add property</button>
  </> : <>
    <p className="component-note">{editScope === 'variant' ? `Edits apply to all states of ${cell.variant} in size ${cell.size}.`
      : `Edits apply to ${selectedTitle}.`} Previewing {appearanceLabels[mode]}.</p>
    {isButtonIcon ? <Switch label="Show icon" checked={showButtonIcon} onChange={next => {
      const changed = changeComponentBinding(version, cell, 'showIcon', { kind: 'text', value: String(next) }, editScope)
      revise(changeComponentCellDetails(changed, cell, { parts: { icon: { status: 'provided' } } }, editScope))
    }} /> : !isSizeShape && <Switch label={button ? 'Enable ' + part.label.toLowerCase() : 'Provide ' + part.label.toLowerCase()}
      checked={partEnabled} onChange={enabled => reviseCellDetails({ parts: { [part.id]: { status: enabled ? 'provided' : 'na' } } })} />}
    {part.status === 'na' && part.required && !isFocusPart && !(isIconOnlyLabel && hasPublishedIcon) && <div data-fix-reason><TextInput label="Reason" error={!part.reason?.trim() ? 'A reason is required.' : undefined}
      value={part.reason ?? ''} onChange={event => reviseCellDetails({ parts: { [part.id]: { reason: event.currentTarget.value } } })} /></div>}
    {button && isIconOnlyLabel && <div data-binding-editor={button.accessibleName}>
      <TextInput label="Accessible name" helper={labelHidden ? 'Uses the hidden label text when no override is entered.'
        : 'Describe the button’s action, for example ‘Search’ or ‘Close dialog’.'}
        error={selectedChecks.find(check => check.fix?.property === button.accessibleName)?.value}
        placeholder={buttonAccessibleName(current, values)} value={String(values[button.accessibleName] ?? buttonAccessibleName(current, values))}
        onChange={event => bind(button.accessibleName, { kind: 'text', value: event.currentTarget.value })} />
    </div>}
    {partEnabled && <>
      {part.id === 'icon' && <EditorOptionGroup label="Icon position" options={button ? ['Leading', 'Trailing'] : ['Leading', 'Trailing', 'Both']}
        {...(button ? { labels: { Leading: 'Before label', Trailing: 'After label' } } : {})}
        value={cellSettings.iconPosition ?? 'Leading'} onChange={iconPosition => reviseCellDetails({ iconPosition })} />}
      <h3>Bindings</h3>
      {visiblePartProperties.length ? visiblePartProperties.map(editBinding) : <p className="component-note">Add a property to bind it to this part.</p>}
      {!isSizeShape && <button type="button" className="doc-add" onClick={() => open({ kind: 'property' })}>+ Add property</button>}
    </>}
  </>
  const checksPanel = <EditorPanel title="Checks" badge={selectedTitle} className="component-inspector">
    <ComponentChecksList checks={selectedChecks} {...(!keptDraft ? { onFix: openCheckFix } : {})} />
    {usedBy}
    <h3>Versions</h3><p className="component-note">Saving creates a draft version. Publish a saved version from History.</p>
    <a href={route + '/history'}>Compare in History</a>
  </EditorPanel>
  const typeControl = <SelectControl aria-label="Component type" leadingIcon={selectLayers} minMenuWidth={320} useAvailableHeight
    value={unclassified ? '' : settings.type} placeholder="Choose a component type" disabled={keptDraft}
    onChange={event => open({ kind: 'type', type: event.currentTarget.value as ComponentType })}>
    {componentTypes.map(type => <option key={type} data-description={componentTypeDefinitions[type].description}>{type}</option>)}
  </SelectControl>

  return <>
    <PageHeader title={name.trim() || 'New component'} id="workspace-home" titleRef={titleRef}
      ancestors={[{ label: 'Components', href: '#components' }]}
      description={tab === 'Docs' ? 'Write and review documentation for this component.'
        : tab === 'Accessibility' ? 'Check variants in Light and Dark and record manual accessibility reviews.'
        : tab === 'Code' ? 'Review the React export for the selected variant.'
        : tab === 'History' ? 'Compare, restore and publish saved component versions.'
        : tab === 'Dependencies' ? 'See the assets this component uses and the versions that reference it.'
        : 'Edit properties, anatomy and token bindings for each variant and state.'}
      status={!dependencyVersion && (dirty || !versions.length) ? <SaveStatus state="unsaved" draftStored={persistDraft && dirty ? draftStored : undefined} />
        : <SaveStatus state="saved" />}
      control={<div className="entity-header-controls"><ComponentVersionField versions={versions}
        selected={dependencyVersion?.id ?? saved.id} dirty={dirty && !dependencyVersion} draftOptions={draftOptions}
        selectedDraft={dependencyVersion ? undefined : selectedDraft}
        heading={name + ' versions'} historyHref={route + '/history'} onSelect={id => {
        if (id === 'earlier-draft' || id === 'configured-draft') {
          viewEarlierDraft(id === 'earlier-draft')
          if (dependencyId) window.location.hash = entityDependencyHref('component', key)
          return
        }
        const next = versions.find(item => item.id === id)
        if (!next) return
        if (tab === 'Dependencies') { window.location.hash = entityDependencyHref('component', key, next.id); return }
        if (splitDrafts) {
          viewEarlierDraft(false)
          if (configuredDraft || id !== configuredSaved?.id) {
            setReviewedVersionId(next.id)
            setSelection(firstComponentCell(openComponent(next)))
          }
          return
        }
        if (dirty) open({ kind: 'switch', version: next })
        else selectVersion(next)
      }} />{deleteAction}</div>}
      {...(setupAction ? { secondary: setupAction } : {})}
      editable={{
        discard: { disabled: !dirty || Boolean(dependencyVersion), disabledReason: 'There are no unsaved changes for this version.', onClick: () => update(undefined) },
        download: tab === 'Docs' ? { label: 'Download Markdown', onClick: () => docsDownload.current?.download() }
          : reactDownloadMenu,
        save: { label: 'Save version', onClick: save, disabled: unclassified || Boolean(dependencyVersion || saved.id && !dirty),
          disabledReason: unclassified ? 'Choose a component type before saving.' : 'There are no unsaved changes for this version.' },
      }} tabs={{ active: tabId, panelId, items: tabs.map(label => ({ label, id: label.toLowerCase(), href: route + '/' + label.toLowerCase() })), label: 'Component views' }} />
    <div id={panelId} role="tabpanel" aria-labelledby={panelId + '-' + tabId} tabIndex={0}>
      {tab === 'Editor' && <VersionIssues dismissKey={workspace.name + ':component:' + key + ':editor'}
        issues={[!name.trim() ? 'This component will be saved as Untitled component.' : undefined,
          duplicateName ? 'Another component has the same name.' : undefined]} />}
      {tab === 'Accessibility' && <VersionIssues dismissKey={workspace.name + ':component:' + key + ':accessibility'}
        revision={version.id} issues={currentIssues} />}
      {(keptDraft || earlierDraft) && <p className="component-note">{keptDraft ? `Reviewing saved version v${saved.number}. Choose a draft in Version to resume editing.`
        : editingEarlierDraft ? `Editing the earlier draft. Switch in Version to work on the configured ${configuredLabel}.`
          : `Your earlier draft is available in Version. Edits here are kept in the ${configuredLabel} working draft.`}</p>}
      {tab === 'Dependencies' ? <EntityDependencyPanel workspace={workspace} entity={entity ?? { id: version.entityId, name, kind: 'component' }}
        version={version.id ? version : undefined} section={section} persistDraft={persistDraft}
        draft={!unclassified && (activeDraft || !version.id) ?
          { version, name, id: draftDependencyId(useConfiguredDraft ? configuredKey : key) } : undefined} />
        : unclassified ? <EditorPanel title={name} action={typeControl}>
        <p className="component-note">This Figma draft has no matching component type. Choose a type to configure it.</p>
        {entity?.figmaDraft && <FigmaDraftDetails source={entity.figmaDraft} />}
      </EditorPanel> : <>
      {tab === 'Editor' && <div className="detailed-component-layout">
        <div className="component-editor-column">
          <EditorPanel title={(version.structure.presentation === 'segment' ? 'Segment' : settings.type) + ' contract'} badge={settings.parts.length + ' parts'}>
            {!keptDraft && <SegmentedControl<ComponentEditScope> label="Apply new edits to" value={editScope} onChange={setEditScope}
              options={[{ label: 'State', value: 'cell' }, { label: 'Variant', value: 'variant' }]} />}
            {cellSettings.parts.map(item => {
              const expanded = expandedPartKey === item.id
              return <Fragment key={item.id}>
                <ComponentEditorRow title={item.label} part={item.id}
                  detail={item.id === inputBehaviourPart ? undefined : button && item.id === 'icon' && !showButtonIcon ? 'Hidden' : item.status === 'na' ? 'Not applicable'
                    : item.properties.filter(property => current.properties[property]).length + ' bindings'}
                  selected={expanded} expanded={expanded} onSelect={() => setExpandedPartKey(expanded ? undefined : item.id)} />
                {expanded && <div className="component-inline-settings" ref={inlineSettings} inert={keptDraft}>{partSettings}</div>}
              </Fragment>
            })}
            {!keptDraft && <button type="button" className="doc-add" onClick={() => open({ kind: 'part' })}>+ Add custom part</button>}
          </EditorPanel>
          {!!cssFindings?.length && <EditorPanel title="Unmapped CSS" badge={String(cssFindings.length)}>
            <p className="component-note">Source file {version.cssImport?.source}</p>
            <ul className="onboarding-list">{cssFindings.map((finding, index) => <li key={index}>
              <strong>{finding.selector}</strong><div><code>{finding.declaration}</code></div>
              <p className="component-note">{finding.reason}</p>
              {!keptDraft && finding.property && finding.state && settings.states.includes(finding.state) && <button
                type="button" className="doc-add" onClick={() => {
                  const part = settings.parts.find(item => item.properties.includes(finding.property!))
                  if (!part) return
                  selectCell({ ...cell, state: finding.state! })
                  openCheckFix({ partId: part.id, property: finding.property! })
                }}>Map {itemLabel(finding.property)}</button>}
            </li>)}</ul>
          </EditorPanel>}
        </div>
        <div className="component-editor-column">
          <EditorPanel title={name.trim() || 'New component'} className="component-canvas-panel"
            titleAction={!keptDraft && <IconButton variant="tertiary" label="Rename component" aria-haspopup="dialog"
              onClick={() => open({ kind: 'renameComponent' })}><img src={pencil} alt="" width={16} height={16} /></IconButton>}
            action={typeControl}>
            <div className="component-canvas-controls">{modeOptions}<div className="component-canvas-actions">
              {settings.type === 'Tag' && <SelectInput label="Tag behaviour" value={tagBehaviour(version)} disabled={keptDraft}
                onChange={event => {
                  const behaviour = event.currentTarget.value === 'filter' ? 'filter' : 'label'
                  const next = changeTagBehaviour(version, behaviour, release.project.foundations)
                  if (next !== version) { revise(next); setSelection(firstComponentCell(openComponent(next))) }
                }}>
                <option value="label">Label</option>
                <option value="filter">Filter</option>
              </SelectInput>}
              <Switch label="Measure" checked={measure} onChange={setMeasure} />
              <div className="component-canvas-zoom" role="group" aria-label="Zoom">
                <IconButton variant="tertiary" label="Zoom out" disabled={zoom <= zoomLimits.min}
                  onClick={() => setZoom(current => Math.max(zoomLimits.min, current - zoomLimits.step))}>
                  <img src={zoomOut} alt="" width={14} height={14} />
                </IconButton>
                <output aria-label="Current zoom">{zoom}%</output>
                <IconButton variant="tertiary" label="Zoom in" disabled={zoom >= zoomLimits.max}
                  onClick={() => setZoom(current => Math.min(zoomLimits.max, current + zoomLimits.step))}>
                  <img src={zoomIn} alt="" width={14} height={14} />
                </IconButton>
              </div></div></div>
            <InteractiveComponentPreview key={JSON.stringify([componentCellKey(cell), inputFormat])}
              {...{ version, cell, release, mode, zoom, measure }} />
            {entity?.figmaDraft && <details><summary>Figma source</summary><FigmaDraftDetails source={entity.figmaDraft} /></details>}
          </EditorPanel>
          <VariantMatrix title="Variants & States" {...{ version, cell, release, mode, checks }} onSelect={selectCell}
            {...(!keptDraft ? { onAdd: axis => open({ kind: 'axis', axis }),
              onRename: (axis, value) => open({ kind: 'renameAxis', axis, value }),
              onRemove: (axis, value) => open({ kind: 'removeAxis', axis, value }) } : {})} />
        </div>
        {checksPanel}
      </div>}
      {tab === 'Docs' && <ComponentDocs {...{ name, version, route, section, release, checks }} downloadRef={docsDownload}
        {...(!keptDraft ? { onChange: documentation => reviseSettings({ ...settings, documentation }) } : {})} />}
      {tab === 'Accessibility' && <div className="detailed-component-layout">
        <div className="component-editor-column"><EditorPanel title="Criteria" badge="WCAG 2.2 AA">
          {criteria.map(item => <ComponentEditorRow key={item.check} title={item.label} detail={item.check}
            selected={criterion === item.check} onSelect={() => setCriterion(item.check)} />)}
        </EditorPanel>
          <ComponentManualChecks version={version} {...(!keptDraft ? { onRecord: (name, result) => reviseSettings({ ...settings,
            manual: { ...settings.manual, [name]: { result, at: new Date().toISOString(), by: workspace.madeBy || 'Navigator Admin' } } }) } : {})} />
        </div>
        <div className="component-editor-column"><EditorPanel title="Appearance">{modeOptions}</EditorPanel>
          <VariantMatrix title={criteria.find(item => item.check === criterion)?.label ?? criterion}
            {...{ version, cell, release, mode, checks, criterion }} onSelect={selectCell} /></div>
        <EditorPanel title={selectedTitle}><h3>Checks</h3><ComponentChecksList checks={selectedChecks} {...(!keptDraft ? { onFix: openCheckFix } : {})} />
          <a className="onboarding-button" href={route + '/editor'}>Open in Editor</a>
          {warning && !keptDraft && <button type="button" className="onboarding-button" onClick={() => open({ kind: 'warning' })}>Accept with a reason</button>}
        </EditorPanel>
      </div>}
      {tab === 'Code' && <EditorPanel title="React" badge={selectedTitle}>
        {download ? <pre className="component-code"><code>{download.source}</code></pre> : <p>Publish the Foundation tokens used by this variant to generate its code.</p>}
      </EditorPanel>}
      {tab === 'History' && <VersionHistory versions={versionRows} groups={groups} preferDraft publishedIds={published.map(item => item.id)}
        getChanges={(from, to) => {
          const target = to === 'earlier-draft' ? earlierDraft?.version
            : to === 'draft' ? (splitDrafts ? configuredDraft : draft)?.version : versions.find(item => item.id === to)
          return target ? componentHistoryChanges(versions.find(item => item.id === from), target, route) : []
        }} {...(!keptDraft ? { onRestoreVersion: id => { const version = versions.find(item => item.id === id); if (version) open({ kind: 'restore', version }) } } : {})}
        onPublish={id => { const version = versions.find(item => item.id === id && !item.publishedAt); if (version) open({ kind: 'publish', version }) }} />}
      </>}
    </div>
    {modal && <TypographyDialog title={modal.kind === 'axis' ? 'Add ' + axisLabel[modal.axis]
      : modal.kind === 'renameAxis' ? (choosingState ? 'Change state' : editingVariant ? 'Edit variant' : 'Rename ' + axisLabel[modal.axis]) : modal.kind === 'renameComponent' ? 'Rename component'
      : modal.kind === 'removeAxis' ? 'Remove ' + axisLabel[modal.axis] + ' “' + (modal.axis === 'states' ? componentStateLabel(modal.value) : modal.value) + '”?' : modal.kind === 'warning' ? 'Accept this warning?'
      : modal.kind === 'switch' ? 'Switch versions?' : modal.kind === 'restore' ? 'Restore as draft?' : modal.kind === 'property' ? 'Add property'
      : modal.kind === 'part' ? 'Add custom part' : modal.kind === 'type' ? 'Change to ' + modal.type + '?' : 'Publish component version?'}
      description={modal.kind === 'axis' ? (modal.axis === 'sizes' ? `Each cell will copy the matching variant and state from size ${cell.size}.`
        : modal.axis === 'states' ? 'Adds a row across all eligible variants and sizes.' : 'The new cells will copy the selected cell.')
        : modal.kind === 'renameAxis' && choosingState ? 'The cells will keep their current settings and bindings.'
        : modal.kind === 'removeAxis' ? (modal.axis === 'states' ? 'This removes the state and its edits from every variant and size.'
          : 'This removes its cells and their edits from the working draft.')
        : modal.kind === 'switch' || modal.kind === 'restore'
        ? 'This replaces the current working draft.' : modal.kind === 'type' ? 'Your existing parts and bindings will be kept.' : modal.kind === 'publish'
          ? 'The published version is available in the Library. Existing references stay pinned to their selected version.' : ''}
      onClose={() => setModal(undefined)}>
      <form className="reuse-editor" onSubmit={confirm}>
        {choosingState ? <SelectInput name="label" label="State" required defaultValue="" {...(dialogError ? { error: dialogError } : {})}>
          <option value="" disabled>Choose a state</option>
          {['States', 'Combinations'].map((group, index) => {
            const options = stateOptions.filter(state => state.includes(' + ') === Boolean(index))
            return options.length > 0 && <optgroup key={group} label={group}>
              {options.map(state => <option key={state} value={state}>{state.includes(' + ') ? state : componentStateLabel(state)}</option>)}
            </optgroup>
          })}
        </SelectInput> : (modal.kind === 'axis' || modal.kind === 'renameAxis' || modal.kind === 'renameComponent' ||
          (modal.kind === 'property' && (!addingInputProperty || customProperty)) || modal.kind === 'part' || modal.kind === 'warning') &&
          <TextInput name="label" label={modal.kind === 'warning' ? 'Reason' : 'Name'} error={dialogError || undefined} required
            defaultValue={modal.kind === 'renameAxis' ? modal.value : modal.kind === 'renameComponent' ? name : ''} autoFocus />}
        {editingButtonVariant && <>
          <Switch label="Persistent active state" checked={persistentActive} onChange={setPersistentActive} />
          <p className="component-note">The button stays active after activation. The variant gets cells in the Active, Active Hover, and Active Focus rows when those rows exist.</p>
        </>}
        {editingVariant && behaviourOptions.length > 0 && <fieldset className="variant-behaviours">
          <legend>Behaviours</legend>
          {behaviourOptions.filter(behaviour => behaviour !== 'mixed' || !variantBehaviours.radio).map(behaviour =>
            <Switch key={behaviour} label={behaviourDefinitions[behaviour].label} checked={Boolean(variantBehaviours[behaviour])}
              onChange={enabled => setVariantBehaviours(previous => ({ ...previous, [behaviour]: enabled }))} />)}
        </fieldset>}
        {addingInputProperty && !customProperty && <SelectInput label="Property" name="inputProperty" required defaultValue=""
          {...(dialogError ? { error: dialogError } : {})} onChange={event => {
            if (event.currentTarget.value === 'custom') setCustomProperty(true)
          }}>
          <option value="" disabled>Choose a property</option>
          {availableInputProperties.map(property => <option key={property} value={property}>
            {property === 'inputFormat' ? 'Input type' : inputOptions[property].label}
          </option>)}
          {removedCustomInputProperties.map(property => <option key={property} value={property}>{itemLabel(property)}</option>)}
          <option value="custom">Custom property…</option>
        </SelectInput>}
        {modal.kind === 'property' && (!addingInputProperty || customProperty) && <><SelectInput label="Property type" name="kind">
          <option value="text">Text</option><option value="boolean">Boolean</option><option value="choice">Variant choice</option><option value="icon">Icon</option>
        </SelectInput><TextInput label="Options for a choice" name="options" helper="Separate values with commas." error={undefined} /></>}
        {modal.kind === 'publish' && <VersionIssues issues={publishingIssues} />}
        <footer className="type-dialog-actions"><button type="button" className="onboarding-button" onClick={() => setModal(undefined)}>Cancel</button>
          <button className="onboarding-button" data-primary="true" type="submit">{modal.kind === 'publish' ? 'Publish' : modal.kind === 'warning'
            ? 'Accept' : modal.kind === 'restore' ? 'Restore' : modal.kind === 'removeAxis' ? 'Remove'
              : modal.kind === 'renameAxis' || modal.kind === 'renameComponent' ? choosingState ? 'Change' : editingVariant ? 'Save changes' : 'Rename'
                : modal.kind === 'type' || modal.kind === 'switch' ? 'Continue' : 'Add'}</button></footer>
      </form>
    </TypographyDialog>}
  </>
}

function summarizeComponentChecks(checks: readonly ComponentCheck[]) {
  const messages = [...new Set(checks.filter(check => check.result === 'fail' || check.result === 'warning')
    .map(check => check.label + ': ' + check.value))]
  return [...messages.slice(0, 4), ...(messages.length > 4
    ? [`${messages.length - 4} more findings.`] : [])]
}
