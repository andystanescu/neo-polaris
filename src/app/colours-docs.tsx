import type { Ref } from 'react'
import { buildContrastMatrix, isMatrixPair, matrixModes, matrixResult, summariseMatrix } from '../domain/contrast-matrix.ts'
import { displayPalette, paletteShadeSteps, resolveSemanticColours, splitColours, type ColourHistory, type ColourWorkingDraft, type Colours, type SemanticBindings } from '../domain/colours.ts'
import { changedDocSections, type DocStarter, type Documentation } from '../domain/documentation.ts'
import { markdownTable } from '../domain/doc-markdown.ts'
import { semanticColourEntries, semanticColourGroups, type SemanticGroupNames } from '../domain/semantic-colour-groups.ts'
import type { Project } from '../domain/project.ts'
import { docSectionCards, DocsTemplate, type DocsDownload, type DocSectionsContent } from './docs-template.tsx'
import { docDataTable, docGuidance } from './doc-generated-content.tsx'
import { TokenRow } from './token-row.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { ColourToken } from '../domain/foundations.ts'
import type { DocumentationIssue, DocumentationSource } from '../domain/health.ts'
import type { publishedFoundationState } from '../domain/foundation-publication.ts'

const coloursRoute = '#foundations/colours'
export const coloursLibraryDoc = '#library/colours-doc'
const modes = ['light', 'dark'] as const
const emptyDocs: Documentation = {}
const colourId = (token: ColourToken) => 'colour/' + tokenPath(token)

export const colourDocStarter: DocStarter = {
  overview: [{ id: 'intro', label: 'Overview', body: 'The colour system defines named roles for surfaces, text, borders and icons. Each role carries separate Light and Dark values. Use the role ID wherever an interface needs that colour.' }],
  building: [{ id: 'palettes', label: 'Store the palette', body: 'Copy the primitive shade IDs and exact values into your token store. Treat shade numbers as identifiers. The values in the shade reference define the palette.' }],
  applying: [{ id: 'roles', label: 'Apply a role', body: 'Bind components to semantic role IDs. Resolve their colour values from the active appearance, using the same IDs in Light and Dark.' }],
  usage: [
    { id: 'use', label: 'Use it for', body: 'Use semantic roles for text, icons, borders and backgrounds in your interface. A component should request a role such as primary text or button label.' },
    { id: 'avoid', label: 'Avoid', body: 'Avoid applying a primitive shade directly when a semantic token already describes the role.' },
  ],
  examples: [
    { id: 'do', label: 'Do', body: 'Use text/on-brand on a brand background and check the pair in both modes.' },
    { id: 'dont', label: 'Don’t', body: 'Choose a shade by its appearance alone. Verify the actual foreground and background together.' },
  ],
  accessibility: [
    { id: 'intro', label: 'Intro', body: 'Use the contrast results as a starting point for accessibility testing in both appearances.' },
    { id: 'picking', label: 'Picking a pair', body: 'Start with a foreground role that matches the content and a background role that matches the surface. Measure the colours as they render together in the receiving system.' },
    { id: 'not-checked', label: 'Colour in context', body: 'Pair status colours with a label or another cue that carries the same meaning. Test text and icons over images, overlays and gradients in their actual context.' },
  ],
  decisions: [{ id: 'decisions', label: 'Decisions to review', body: 'Review which foreground and background pairs need to be declared. Check borderline ratios before adding new uses.' }],
}

const sectionDescriptions: DocSectionsContent = {
  overview: { description: 'Explain what the colour foundations are for and when to use them.' },
  building: { description: 'Describe how to build a palette and which controls to use.' },
  applying: { description: 'Explain how to apply the palettes and semantic roles.' },
  using: { description: 'Describe how colours behave across states and modes.' },
  usage: { description: 'Document the situations where these colour foundations should be used.' },
  examples: { description: 'Give paired examples that show a good choice and a choice to avoid.' },
  content: { description: 'Document naming, terminology, casing, and labels for colour tokens.' },
  decisions: { description: 'Record open decisions that need further review.' },
}

function colourDocData(project: Project, colours: Colours, bindings: SemanticBindings, groups: SemanticGroupNames,
  exclusions: readonly string[]) {
  const { palettes, semantic } = splitColours(colours)
  const entries = semanticColourEntries(semantic, colours, bindings)
  const data = semanticColourGroups(entries, colours, bindings, groups, project, palettes)
  const { pairs } = buildContrastMatrix(data, bindings, project, exclusions)
  const summaries = { light: summariseMatrix(pairs.values(), 'light'), dark: summariseMatrix(pairs.values(), 'dark') }
  const fails = modes.flatMap(mode => [...pairs.values()].filter(pair => isMatrixPair(pair) && matrixResult(pair, mode) === 'fails')
    .map(pair => ({ mode, pair })))
  const reviewKey = JSON.stringify([summaries, fails.map(({ mode, pair }) => [mode, pair.key, pair.ratios[mode]])])
  return { entries, data, summaries, fails, pairs, reviewKey }
}

export function workingColourDocs(workspace: WorkspaceDraft, draft?: ColourWorkingDraft) {
  const bindings = draft?.bindings ?? workspace.semanticColourBindings ?? {}
  return {
    project: workspace.project, bindings,
    colours: draft ? resolveSemanticColours(draft.colours, bindings) : workspace.project.foundations.colours,
    names: draft?.names ?? workspace.paletteNames,
    groups: draft?.groups ?? workspace.semanticGroupNames,
    exclusions: draft?.excludedPairs ?? workspace.excludedContrastPairs,
    docs: draft?.documentation ?? workspace.colourDocumentation,
  }
}

type ColourDocSources = {
  project: Project; colours: Colours; bindings: SemanticBindings; names?: WorkspaceDraft['paletteNames']
  groups?: SemanticGroupNames | undefined; exclusions?: readonly string[] | undefined
}

const link = (view: string) => `${coloursRoute}/${view}`

function colourDocsContent({ project, colours, bindings, names = {}, groups = {}, exclusions = [] }: ColourDocSources) {
  const { entries, data, summaries, fails, pairs, reviewKey } = colourDocData(project, colours, bindings, groups, exclusions)
  const checked = (totals: typeof summaries.light) => totals.pass + totals.close + totals.fails + totals.exempt
  const restricted = [...pairs.values()].filter(pair => pair.excluded)
  const examples = [...pairs.values()].filter(pair => pair.group === 'text' && !pair.exempt && isMatrixPair(pair) &&
    modes.every(mode => (pair.ratios[mode] ?? 0) >= pair.threshold))
  const example = examples.find(pair => tokenPath(pair.foreground) === 'text/primary' && tokenPath(pair.background) === 'bg/surface') ?? examples[0]
  const shades = data.palettes.flatMap(palette => paletteShadeSteps(palette).flatMap(step => {
    const value = palette.shades[step]
    return value ? [[colourId(`colour.${palette.id}.${step}`), value]] : []
  }))
  const noFailures = checked(summaries.light) || checked(summaries.dark) ? 'No checked pairs fail in either mode.' : 'No pairs have resolved ratios yet.'
  const summaryHeaders = ['Mode', 'Pass', 'Close', 'Below AA', 'Exempt', 'Unavailable']
  const summaryRows = modes.map(mode => {
    const { pass, close, fails, exempt, unavailable } = summaries[mode]
    return [matrixModes[mode], pass, close, fails, exempt, unavailable] as const
  })
  const contrastTable = <div className="doc-table-wrap"><table className="doc-data-table" aria-label="Contrast summary">
    <thead><tr>{summaryHeaders.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{summaryRows.map(([mode, ...row]) => <tr key={mode}><th scope="row">{mode}</th>
      {row.map((value, index) => <td key={summaryHeaders[index]}>{value}</td>)}
    </tr>)}</tbody>
  </table></div>
  return {
    ...sectionDescriptions,
    anatomy: { title: 'Scale', meta: `${data.palettes.length} palettes`, generatedEmpty: !data.palettes.length,
      description: 'Exact values to copy into a token store.',
      action: { label: 'Open Primitives', href: link('primitives') }, generated: [{
        id: 'palettes', label: 'Primitive palettes', source: 'Palette data', reference: true,
        markdown: data.palettes.length ? markdownTable(['Palette', 'Base (500)', 'Shades'], data.palettes.map(({ id, shades }) =>
          [names[id] ?? displayPalette(id), shades[500]?.toUpperCase() ?? 'No base', Object.keys(shades).length])) : 'No primitive palettes yet.',
        body: data.palettes.length ? <ul className="doc-token-list">{data.palettes.map(({ id, shades }) =>
          <TokenRow key={id} name={names[id] ?? displayPalette(id)} colour={shades[500]}
            value={`${shades[500]?.toUpperCase() ?? 'No base'} · ${Object.keys(shades).length} shades`} />)}</ul>
          : <p>No primitive palettes yet.</p>,
      }, { id: 'shades', label: 'Primitive shade reference', source: 'Palette data', reference: true,
        ...docDataTable(['Token ID', 'Value (sRGB hex)'], shades, 'No primitive shades are defined.') }] },
    variants: { title: 'Tokens & modes', meta: `${entries.size} · 2 modes`, generatedEmpty: !entries.size,
      description: 'Semantic tokens and their resolved shades in Light and Dark.',
      action: { label: 'Open Semantic tokens', href: link('semantic') }, generated: [{
        id: 'modes', label: 'Semantic colour reference', source: 'Resolved colour values', reference: true,
        markdown: entries.size ? markdownTable(['Token ID', 'Light (sRGB hex)', 'Dark (sRGB hex)'], [...entries.keys()].map(token =>
          [colourId(token), data.light[token] ?? 'Unmapped', data.dark[token] ?? 'Unmapped'])) : 'No semantic tokens yet.',
        body: entries.size ? <ul className="doc-token-list">{[...entries.keys()].map(token =>
          <TokenRow key={token} name={tokenPath(token)} colour={data.light[token] ?? data.dark[token]}
            value={`Light ${data.light[token] ?? 'Unmapped'} · Dark ${data.dark[token] ?? 'Unmapped'}`} />)}</ul>
          : <p>No semantic tokens yet.</p>,
      }] },
    applying: { ...sectionDescriptions.applying, generatedAfterIntro: true, generated: [
      { id: 'apply-colours', label: 'Set up colour roles in your system', source: 'Implementation guidance',
        ...docGuidance([
          'Create a colour token collection and keep each token ID from the reference. If your system uses a different naming scheme, keep a mapping from each original ID to its local name.',
          'Store the Light and Dark values under the same semantic ID in separate appearance sets. Use sRGB hex values as listed. If a value includes alpha, preserve its transparency when converting to the receiving format.',
          'Assign background roles to surfaces and foreground roles to text, icons and borders. Give each interaction state its own role where the reference defines one. Resolve foreground and background from the same active appearance.',
          'Treat an Unmapped value as missing. Supply and validate a value for that appearance in your system before using the role.',
        ]) },
      ...(example ? [{ id: 'colour-example', label: 'Worked example · applying a text and surface pair', source: 'Resolved colour values', reference: true,
        ...docDataTable(['Usage', 'Token ID', 'Light', 'Dark'], [
          ['Text foreground', colourId(example.foreground), data.light[example.foreground] ?? 'Unmapped', data.dark[example.foreground] ?? 'Unmapped'],
          ['Surface background', colourId(example.background), data.light[example.background] ?? 'Unmapped', data.dark[example.background] ?? 'Unmapped'],
        ], '') }] : []),
    ] },
    accessibility: {
      description: 'The contrast summary and warnings are generated from the Contrast Matrix. The intro and rules are written guidance.',
      generatedAfterIntro: true, meta: fails.length ? `${fails.length} ${fails.length === 1 ? 'warning' : 'warnings'}` : 'to review',
      reviewKey,
      action: { label: 'Open Contrast Matrix', href: link('contrast') },
      generated: [
        { id: 'contrast-summary', label: 'Contrast results for evaluated pairs', source: 'Contrast results', reference: true,
          markdown: markdownTable(summaryHeaders, summaryRows), body: contrastTable },
        { id: 'fails', label: 'Pairs below the required contrast', source: 'Contrast results', reference: true,
          markdown: fails.length ? markdownTable(['Foreground ID', 'Background ID', 'Measured ratio', 'Required ratio', 'Appearance'], fails.map(({ mode, pair }) =>
            [colourId(pair.foreground), colourId(pair.background), `${pair.ratios[mode]?.toFixed(2)}:1`,
              `${pair.threshold}:1`, matrixModes[mode]])) : noFailures,
          body: fails.length ? <ul className="doc-fail-list">{fails.map(({ mode, pair }) => <li key={mode + pair.key}>
            <code>{tokenPath(pair.foreground)} on {tokenPath(pair.background)}</code>
            <span>{pair.ratios[mode]?.toFixed(2)}:1 · {matrixModes[mode]} · {pair.usage.length ? 'in use' : 'declared, unused'}</span>
          </li>)}</ul> : <p>{noFailures}</p> },
        ...(restricted.length ? [{ id: 'restricted', label: 'Pairings marked Not allowed', source: 'Pairing rules', reference: true,
          ...docDataTable(['Foreground ID', 'Background ID'], restricted.map(pair =>
            [colourId(pair.foreground), colourId(pair.background)]), '') }] : []),
        { id: 'contrast-use', label: 'Validate contrast in the receiving system', source: 'Implementation guidance',
          ...docGuidance([
            'Treat the results as a reference for evaluated pairs. Measure every pair you introduce in the receiving system, including new backgrounds, interaction states and transparent layers.',
            'For WCAG 2.2 AA, use at least 4.5:1 for ordinary text and 3:1 for large text that qualifies under the criterion. For non-text visual cues required to identify an interface control or meaningful graphic, use at least 3:1 against adjacent colours.',
            'Where a pair fails, choose a different role or adjust the local values. Recheck both appearances and every context that shares the role before release.',
          ], [
            { label: 'WCAG 2.2 contrast for text', href: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html' },
            { label: 'WCAG 2.2 non-text contrast', href: 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html' },
          ]) },
      ],
    },
    related: { title: 'Integration checklist', generated: [{
      id: 'integration', label: 'Before releasing the colours', source: 'Implementation guidance',
      ...docGuidance([
        'Check that every role used by a component resolves in both appearances, including when the appearance changes at runtime.',
        'Audit real surfaces, interactive states and status cues for contrast and legibility. Record the pairs you validated alongside your token release.',
        'Version the token values with the receiving system. When a value changes, review every component that consumes the role.',
      ]),
    }] },
  } satisfies DocSectionsContent
}

export function colourDocIssues(sources: ColourDocSources & { docs?: Documentation | undefined },
  source: DocumentationSource): DocumentationIssue[] {
  const route = source === 'published' ? coloursLibraryDoc : link('docs')
  return docSectionCards('Colours', sources.docs ?? emptyDocs, colourDocStarter, colourDocsContent(sources))
    .flatMap(({ id, status, title }) => status === 'review' || status === 'missing'
      ? [{ id, title, status, source, href: route + '/' + id }] : [])
}

export function publishedColourDocs(release: ReturnType<typeof publishedFoundationState>) {
  const revision = release.colour
  if (!revision) return
  return {
    project: release.project, colours: revision.colours, bindings: release.bindings,
    names: revision.settings?.names, groups: revision.settings?.groups, exclusions: revision.settings?.excludedPairs,
    docs: revision.settings?.documentation,
  }
}

export function ColoursDocs({ docs = emptyDocs, section, history = [], onChange, library = false, downloadRef, ...sources }:
  ColourDocSources & {
    docs?: Documentation | undefined; section: string | undefined; history?: readonly ColourHistory[]
    onChange?: (docs: Documentation) => void; library?: boolean; downloadRef?: Ref<DocsDownload>
  }) {
  const lastChange = history.find((revision, index) => changedDocSections(history[index + 1]?.settings?.documentation, revision.settings?.documentation)
    .some(entry => entry.id === (section ?? 'accessibility')))
  return <DocsTemplate name="Colours" route={library ? coloursLibraryDoc : link('docs')} section={section}
    defaultSection={library ? 'overview' : 'accessibility'} docs={docs} starter={colourDocStarter} content={colourDocsContent(sources)}
    downloadRef={downloadRef} showReviewStatus={library}
    lastChange={lastChange && new Date(lastChange.updatedAt ?? lastChange.savedAt).toLocaleDateString()}
    {...(onChange ? { onChange, libraryHref: coloursLibraryDoc, historyHref: link('history') } : {})} />
}

export function PublishedColoursDocs({ release, section }: { release: ReturnType<typeof publishedFoundationState>; section: string | undefined }) {
  const sources = publishedColourDocs(release)
  if (!sources) return <section className="onboarding-panel"><h2>No published colour version yet</h2>
    <p>Colours documentation will appear here after a version is published.</p></section>
  return <ColoursDocs {...sources} section={section} library />
}
