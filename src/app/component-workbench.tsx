import { useMemo, useState } from 'react'
import { resolveSemanticColours } from '../domain/colours.ts'
import { elevationName } from '../domain/elevation.ts'
import { typeStyleOptionLabel } from '../domain/typography.ts'
import type { publishedFoundationState } from '../domain/foundation-publication.ts'
import { componentContrastPairs } from '../domain/contrast-matrix.ts'
import { resolveComposition, listRegionOptions } from '../domain/composition.ts'
import { listPropertyTokenOptions, type Entity, type Project, type Version, type Reference } from '../domain/project.ts'
import { compositionReactDownload } from './composition-download.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { readComponentDraft, writeComponentDraft, type SaveWorkspace } from './preview-session.ts'
import { MissingFoundationToken, type PropertyValue, type SpacingToken } from '../domain/foundations.ts'
import { CompositionPreview } from './catalogue.tsx'
import { SelectInput, TextArea, TextInput } from './form-fields.tsx'
import { Switch } from './switch.tsx'
import { ComplianceRow } from './compliance-row.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import { PageHeader, type PageHeaderProps } from './page-header.tsx'
import { downloadReact } from './download-file.ts'
import { figmaFilterTagGroupId, toFilterPattern } from '../domain/filter-tag-design.ts'

export function ComponentWorkbench({ workspace, release, entity, version, onSave, header, panelId, searchTarget }: {
  workspace: WorkspaceDraft; release: ReturnType<typeof publishedFoundationState>; entity: Entity; version: Version; onSave: SaveWorkspace
  header: PageHeaderProps; panelId: string; searchTarget: string | undefined
}) {
  const { bindings, darkElevation } = release
  const filterGroup = version.kind === 'pattern' && version.presentation === 'filter-tag-group'
  const [working, setDraft] = useState<Version | undefined>(() => {
    if (!filterGroup || entity.id !== figmaFilterTagGroupId) return
    const recovered = readComponentDraft(workspace, entity.id)
    if (!recovered || recovered.version.structure.presentation !== 'filter-tag-group') return
    return toFilterPattern({ ...recovered.version, id: version.id, number: version.number }, version.regions[0]?.items[0])
  })
  const draft = working?.id === version.id ? working : version
  const segmented = draft.kind === 'pattern' && draft.presentation === 'segmented-control'
  const [showResponsive, setShowResponsive] = useState(false)
  const [previewWidth, setPreviewWidth] = useState<number>()
  const [darkPreview, setDarkPreview] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(version)
  const project: Project = { ...release.project, versions: { ...release.project.versions, [draft.id]: draft } }
  const exportVersion = filterGroup ? draft : version
  const exportProject = filterGroup ? project : release.project
  const reactDownload = useMemo(() => {
    try { return compositionReactDownload(exportProject, exportVersion, entity, bindings, darkElevation) }
    catch { return undefined }
  }, [exportProject, exportVersion, entity, bindings, darkElevation])
  const owner = { entityId: draft.entityId, versionId: draft.id, kind: draft.kind }
  const disallowed = draft.kind === 'component' ? componentContrastPairs(draft)
    .filter(pair => release.colour?.settings?.excludedPairs?.includes(pair.key)) : []
  let preview
  let error
  try {
    const previewProject = darkPreview ? {
      ...project, foundations: { ...project.foundations,
        colours: resolveSemanticColours(project.foundations.colours, bindings, 'dark') },
    } : project
    preview = <CompositionPreview node={resolveComposition(previewProject, owner, darkPreview ? darkElevation : undefined)}
      interactive={{ release, mode: darkPreview ? 'dark' : 'light' }}
      {...(previewWidth === undefined ? {} : { width: previewWidth })} />
  } catch (cause) {
    error = cause instanceof MissingFoundationToken ? `Publish a foundation version containing "${cause.token}" to preview this item.`
      : cause instanceof Error ? cause.message : 'The preview could not be rendered.'
  }
  function change(name: string, value: PropertyValue) {
    setDraft({ ...draft, properties: { ...draft.properties, [name]: value } })
  }
  const shadowProperty = draft.kind === 'component' ? draft.structure.styles.boxShadow : undefined
  const shadow = shadowProperty ? draft.properties[shadowProperty] : undefined
  const elevationTokens = Object.keys(project.foundations.elevation ?? {})
  function selectElevation(token: string) {
    if (draft.kind !== 'component') return
    const styles = { ...draft.structure.styles }
    const properties = { ...draft.properties }
    const original = version.kind === 'component' ? version.structure.styles.boxShadow : undefined
    const originalValue = original ? version.properties[original] : undefined
    if (!token) {
      if (shadowProperty && shadow?.kind === 'elevation' &&
        !Object.entries(styles).some(([style, property]) => style !== 'boxShadow' && property === shadowProperty)) {
        delete properties[shadowProperty]
      }
      if (original && originalValue?.kind === 'text') { styles.boxShadow = original; properties[original] = originalValue }
      else delete styles.boxShadow
    } else {
      let name = shadow?.kind === 'elevation' ? shadowProperty! : 'Elevation'
      let suffix = 1
      if (shadow?.kind !== 'elevation') {
        while (Object.hasOwn(properties, name)) name = 'Elevation ' + ++suffix
      }
      styles.boxShadow = name
      properties[name] = { kind: 'elevation', token }
    }
    setDraft({ ...draft, properties, structure: { ...draft.structure, styles } })
  }
  function changeRegion(regionId: string, update: { gap?: SpacingToken; flow?: 'row' | 'column'; refs?: Reference<'component' | 'pattern'>[] }) {
    if (draft.kind === 'component') return
    const base = (arrangement: typeof draft.regions[number]['base']) => ({
      ...arrangement, ...(update.gap ? { gap: update.gap } : {}), ...(update.flow ? { flow: update.flow } : {}),
    })
    if (draft.kind === 'pattern') {
      setDraft({ ...draft, regions: draft.regions.map(region => region.id === regionId ? { ...region, base: base(region.base),
        items: update.refs ? update.refs.filter((ref): ref is Reference<'component'> => ref.kind === 'component') : region.items } : region) })
    } else {
      setDraft({ ...draft, regions: draft.regions.map(region => region.id === regionId ? { ...region, base: base(region.base),
        items: update.refs ?? region.items } : region) })
    }
  }
  return <>
    <PageHeader {...header} version={version.number} editable={{
    discard: { onClick: () => { if (filterGroup) writeComponentDraft(workspace, entity.id); setDraft(undefined) }, disabled: !dirty, disabledReason: 'No unsaved changes to discard.' },
      download: { label: 'Download React', onClick: () => { if (reactDownload) downloadReact(reactDownload) },
        disabled: !reactDownload, disabledReason: 'The saved version must have a valid composition before downloading.' },
      save: { onClick: () => { if (onSave({ ...workspace, project: { ...workspace.project, versions: project.versions } }, 'Library changes saved')) {
        if (filterGroup) writeComponentDraft(workspace, entity.id)
        setDraft(undefined)
      } },
        disabled: !dirty, disabledReason: 'No unsaved changes to save.' },
    }} />
    <section className="onboarding-panel workspace-search-target reuse-editor" id={panelId} role="tabpanel"
      aria-labelledby={`${panelId}-configure`} data-search-target={searchTarget} tabIndex={0}>
    <div className="reuse-grid">
      <div className="reuse-editor">
        <h3>Properties</h3>
        {disallowed.length > 0 && <ul className="semantic-compliance-list" role="status">
          {disallowed.map(({ key, foreground, background }) => <ComplianceRow key={key} result="warning"
            check={`${tokenPath(foreground)} on ${tokenPath(background)} is marked as not allowed in Contrast Matrix.`} />)}
        </ul>}
        {Object.entries(draft.properties).map(([name, property]) => {
          if (filterGroup && name === 'layout') return <SelectInput key={name} label="Layout" value={property.kind === 'text' ? property.value : 'wrapped'}
            onChange={event => change(name, { kind: 'text', value: event.currentTarget.value })}>
            <option value="wrapped">Wrapped</option><option value="collapsed">Collapsed</option>
          </SelectInput>
          if (filterGroup && !['label', 'primaryInk', 'ink', 'labelType', 'bodyType', 'tagGap', 'headerGap'].includes(name)) return null
          if (name === shadowProperty && property.kind === 'elevation') return null
          if (property.kind === 'text') return <TextInput key={name} label={name} value={property.value} error={undefined}
            onChange={event => change(name, { kind: 'text', value: event.currentTarget.value })} />
          const options = listPropertyTokenOptions(project, owner, name)
          return <SelectInput key={name} label={name} value={property.token}
            onChange={event => change(name, { kind: property.kind, token: event.currentTarget.value } as PropertyValue)}>
            {!options.some(option => option.token === property.token) && <option value={property.token}>
              {property.kind === 'elevation' ? elevationName(property.token, release.elevation?.entries)
                : property.kind === 'typography' ? typeStyleOptionLabel(release.typography, property.token) : property.token} (missing)
            </option>}
            {options.map(option => <option key={option.token} value={option.token}>{property.kind === 'elevation'
              ? elevationName(option.token, release.elevation?.entries)
              : property.kind === 'typography' ? typeStyleOptionLabel(release.typography, option.token) : `${option.token} · ${option.value}`}</option>)}
          </SelectInput>
        })}
        {draft.kind === 'component' && (elevationTokens.length > 0 || (shadow && shadow.kind === 'elevation')) &&
          <SelectInput label="Elevation token" value={shadow && shadow.kind === 'elevation' ? shadow.token : ''}
            onChange={event => selectElevation(event.currentTarget.value)}>
            <option value="">Use component shadow</option>
            {shadow && shadow.kind === 'elevation' && !elevationTokens.includes(shadow.token) &&
              <option value={shadow.token}>{elevationName(shadow.token, release.elevation?.entries)} (missing)</option>}
            {elevationTokens.map(token => <option key={token} value={token}>{elevationName(token, release.elevation?.entries)}</option>)}
          </SelectInput>}
        {draft.kind !== 'component' && <><h3>Regions</h3>
          {!segmented && !filterGroup && <Switch label="Show responsive rules" checked={showResponsive} onChange={setShowResponsive} />}
          {draft.regions.map(region => {
            const options = listRegionOptions(project, { ...owner, kind: draft.kind }, region.id)
            return <fieldset className="reuse-editor" key={region.id}><legend>{region.id}</legend>
              {!segmented && !filterGroup && <><SelectInput label="Flow" value={region.base.flow}
                onChange={event => changeRegion(region.id, { flow: event.currentTarget.value === 'row' ? 'row' : 'column' })}>
                <option value="row">Row</option><option value="column">Column</option>
              </SelectInput>
              <SelectInput label="Spacing token" value={region.base.gap}
                onChange={event => changeRegion(region.id, { gap: event.currentTarget.value as SpacingToken })}>
                {!Object.hasOwn(project.foundations.spacing, region.base.gap) && <option value={region.base.gap}>{region.base.gap} (missing)</option>}
                {Object.keys(project.foundations.spacing).map(token => <option key={token}>{token}</option>)}
              </SelectInput></>}
              {Array.from({ length: Math.min(region.accepts.maxItems, region.items.length + 1) }, (_, index) => {
                const current = region.items[index]
                return <SelectInput key={index} label={filterGroup ? 'Filter Tag version' : 'Reference ' + (index + 1)} value={current?.versionId ?? ''}
                  onChange={event => {
                    const replacement = options.find(option => option.versionId === event.currentTarget.value)
                    const refs = [...region.items]
                    if (replacement) refs[index] = replacement
                    else refs.splice(index, 1)
                    changeRegion(region.id, { refs })
                  }}>
                  <option value="" disabled={index < region.accepts.minItems}>None</option>
                  {current && !options.some(option => option.versionId === current.versionId) &&
                    <option value={current.versionId}>{current.entityId} (unavailable)</option>}
                  {options.map(option => <option key={option.versionId} value={option.versionId}>
                    {project.entities[option.entityId]?.name ?? option.entityId} · v{project.versions[option.versionId]?.number}
                  </option>)}
                </SelectInput>
              })}
              {showResponsive && (region.responsive.length ? <ul>{region.responsive.map(rule => <li key={rule.from}>{rule.from} · {rule.flow} · {rule.gap}</li>)}</ul>
                : <p>No responsive rules.</p>)}
            </fieldset>
          })}
        </>}
      </div>
      <div className="reuse-editor">
        <h3>Live preview</h3>
        {draft.kind !== 'component' && !segmented && !filterGroup && Object.keys(project.foundations.breakpoints).length > 0 &&
          <SelectInput label="Preview width" value={previewWidth ?? ''} onChange={event =>
            setPreviewWidth(event.currentTarget.value ? Number(event.currentTarget.value) : undefined)}>
            <option value="">Base arrangement</option>
            {Object.entries(project.foundations.breakpoints).map(([token, value]) =>
              <option key={token} value={value}>{token} · {value}px</option>)}
          </SelectInput>}
        {(Object.values(bindings).some(mapping => mapping?.dark || mapping?.darkDirect) ||
          Object.keys(darkElevation).length > 0) &&
          <Switch label="Preview dark mode" checked={darkPreview} onChange={setDarkPreview} />}
        <div className="reuse-preview" data-dark-preview={darkPreview} tabIndex={0} role="group"
          aria-label={`${entity.kind} preview canvas`}>{error ? <p role="status">{error}</p> : preview}</div>
        {draft.kind === 'component' && <><h3>Anatomy</h3>
          <dl className="workspace-tokens">
            <div><dt>Element</dt><dd>{draft.structure.element}</dd></div>
            {Object.entries(draft.structure.styles).map(([part, binding]) => <div key={part}><dt>{part}</dt><dd>{binding}</dd></div>)}
          </dl></>}
        <h3>Documentation</h3>
        <TextArea label="Intended use" value={draft.contract.intendedUse}
          onChange={event => setDraft({ ...draft, contract: { ...draft.contract, intendedUse: event.currentTarget.value } })} />
        {(['behaviour', 'accessibility'] as const).map(key => <TextArea key={key} label={key === 'behaviour' ? 'Behaviour' : 'Accessibility'}
          value={draft.contract[key].join('\n')} helper="One item per line"
          onChange={event => setDraft({ ...draft, contract: { ...draft.contract, [key]: event.currentTarget.value.split('\n') } })} />)}
      </div>
    </div>
    </section>
  </>
}
