import { buildContrastMatrix, isMatrixPair, matrixModes, matrixResult, summariseMatrix } from '../domain/contrast-matrix.ts'
import { displayPalette, splitColours, type ColourHistory, type Colours, type SemanticBindings } from '../domain/colours.ts'
import { publishedColourVersions } from '../domain/colour-publication.ts'
import { changedDocSections, docSections, docSectionReview, type DocStarter, type Documentation } from '../domain/documentation.ts'
import { semanticColourEntries, semanticColourGroups, type SemanticGroupNames } from '../domain/semantic-colour-groups.ts'
import type { Project } from '../domain/project.ts'
import { DocsTemplate, type DocSectionsContent } from './docs-template.tsx'
import { TokenRow } from './token-row.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'

const coloursRoute = '#foundations/colours'
export const coloursLibraryDoc = '#library/colours-doc'
const modes = ['light', 'dark'] as const
const emptyDocs: Documentation = {}

export const colourDocStarter: DocStarter = {
  overview: [{ id: 'intro', label: 'Overview', body: 'Polaris colours pair primitive palettes with semantic tokens for Light and Dark. Reach for a semantic token when a colour expresses a role, such as text, a border, or a background.' }],
  building: [{ id: 'palettes', label: 'Build a palette', body: 'Start with shade 500 in Primitives. Choose a generation method and lock individual shades when you need to keep an exact value.' }],
  applying: [{ id: 'roles', label: 'Apply a role', body: 'Map each semantic token to a primitive shade in each mode. Keep token names tied to the role so a palette can change independently.' }],
  usage: [
    { id: 'use', label: 'Use it for', body: 'Use semantic colours for text, icons, borders, and backgrounds that appear in a Polaris component or layout.' },
    { id: 'avoid', label: 'Avoid', body: 'Avoid applying a primitive shade directly when a semantic token already describes the role.' },
  ],
  examples: [
    { id: 'do', label: 'Do', body: 'Use text/on-brand on a brand background and check the pair in both modes.' },
    { id: 'dont', label: 'Don’t', body: 'Choose a shade by its appearance alone. Verify the actual foreground and background together.' },
  ],
  accessibility: [
    { id: 'intro', label: 'Intro', body: 'Polaris colours target WCAG 2.2 AA in Light and Dark. Text needs 4.5:1. Icons, control borders, and focus marks need 3:1. Disabled controls are exempt.' },
    { id: 'picking', label: 'Picking a pair', body: 'Start from the role. Text on a surface uses text/*, and icons use icon/*. Check the pair in the Contrast Matrix before using it.' },
    { id: 'not-checked', label: 'Not checked here', body: 'Pair every status colour with an icon or a word. Focus marks are checked in the Borders group of the matrix. Check text over images or gradients in context.' },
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
  return { entries, data, summaries, fails, reviewKey }
}

export function colourDocIssues(workspace: WorkspaceDraft) {
  const { entries, data, reviewKey } = colourDocData(workspace.project, workspace.project.foundations.colours,
    workspace.semanticColourBindings ?? {}, workspace.semanticGroupNames ?? {}, workspace.excludedContrastPairs ?? [])
  const generated = { anatomy: data.palettes.length > 0, variants: entries.size > 0, accessibility: true, related: true }
  return docSections.flatMap(({ id, title, required }) => {
    const { status } = docSectionReview(id, workspace.colourDocumentation ?? emptyDocs, colourDocStarter,
      Object.hasOwn(generated, id) && generated[id as keyof typeof generated], id === 'accessibility' ? reviewKey : undefined)
    if (status !== 'review' && !(status === 'missing' && required)) return []
    return [{ id, title: id === 'anatomy' ? 'Scale' : id === 'variants' ? 'Tokens & modes' : title,
      status, href: `${coloursRoute}/docs/${id}` }]
  })
}

export function ColoursDocs({ project, colours, bindings, names = {}, groups = {}, exclusions = [], docs = emptyDocs,
  section, history = [], onChange, library = false }: {
  project: Project; colours: Colours; bindings: SemanticBindings; names?: WorkspaceDraft['paletteNames']
  groups?: SemanticGroupNames | undefined; exclusions?: readonly string[] | undefined
  docs?: Documentation | undefined; section: string | undefined; history?: readonly ColourHistory[]
  onChange?: (docs: Documentation) => void; library?: boolean
}) {
  const { entries, data, summaries, fails, reviewKey } = colourDocData(project, colours, bindings, groups, exclusions)
  const lastChange = history.find((revision, index) => changedDocSections(history[index + 1]?.settings?.documentation, revision.settings?.documentation)
    .some(entry => entry.id === (section ?? 'accessibility')))
  const checked = (totals: typeof summaries.light) => totals.pass + totals.close + totals.fails + totals.exempt
  const link = (view: string) => `${coloursRoute}/${view}`
  const contrastTable = <div className="doc-table-wrap"><table className="doc-data-table" aria-label="Contrast summary">
    <thead><tr><th scope="col">Mode</th><th scope="col">Pass</th><th scope="col">Close</th><th scope="col">Fails</th><th scope="col">Exempt</th><th scope="col">Unavailable</th></tr></thead>
    <tbody>{modes.map(mode => <tr key={mode}><th scope="row">{matrixModes[mode]}</th>
      <td>{summaries[mode].pass}</td><td>{summaries[mode].close}</td><td>{summaries[mode].fails}</td>
      <td>{summaries[mode].exempt}</td><td>{summaries[mode].unavailable}</td>
    </tr>)}</tbody>
  </table></div>
  const content: DocSectionsContent = {
    ...sectionDescriptions,
    anatomy: { title: 'Scale', meta: `${data.palettes.length} palettes`, generatedEmpty: !data.palettes.length,
      description: 'Palettes and base shades are generated from Primitives.',
      action: { label: 'Open Primitives', href: link('primitives') }, generated: [{
        id: 'palettes', label: 'Primitive palettes', source: 'Source · Primitives',
        body: data.palettes.length ? <ul className="doc-token-list">{data.palettes.map(({ id, shades }) =>
          <TokenRow key={id} name={names[id] ?? displayPalette(id)} colour={shades[500]}
            value={`${shades[500]?.toUpperCase() ?? 'No base'} · ${Object.keys(shades).length} shades`} />)}</ul>
          : <p>No primitive palettes yet.</p>,
      }] },
    variants: { title: 'Tokens & modes', meta: `${entries.size} · 2 modes`, generatedEmpty: !entries.size,
      description: 'Semantic tokens and their resolved shades in Light and Dark.',
      action: { label: 'Open Semantic tokens', href: link('semantic') }, generated: [{
        id: 'modes', label: 'Semantic tokens', source: 'Source · Semantic tokens',
        body: entries.size ? <ul className="doc-token-list">{[...entries.keys()].map(token =>
          <TokenRow key={token} name={tokenPath(token)} colour={data.light[token] ?? data.dark[token]}
            value={`Light ${data.light[token] ?? 'Unmapped'} · Dark ${data.dark[token] ?? 'Unmapped'}`} />)}</ul>
          : <p>No semantic tokens yet.</p>,
      }] },
    accessibility: {
      description: 'The contrast summary and failures are generated from the Contrast Matrix. The intro and rules are written guidance.',
      generatedAfterIntro: true, meta: fails.length ? `${fails.length} ${fails.length === 1 ? 'fail' : 'fails'}` : 'to review',
      reviewKey,
      action: { label: 'Open Contrast Matrix', href: link('contrast') },
      generated: [
        { id: 'contrast-summary', label: 'Contrast summary · from Contrast Matrix', source: 'Source · Contrast Matrix',
          body: <p>{modes.map(mode => {
            const current = summaries[mode]
            return `${matrixModes[mode]} checked ${checked(current)} pairs · ${current.pass} pass, ${current.close} close, ${current.fails} fail, ${current.exempt} exempt${current.unavailable ? `, ${current.unavailable} unavailable` : ''}.`
          }).join(' ')}</p>, preview: contrastTable },
        { id: 'fails', label: 'Fails', source: 'Source · Contrast Matrix',
          body: fails.length ? <ul className="doc-fail-list">{fails.map(({ mode, pair }) => <li key={mode + pair.key}>
            <code>{tokenPath(pair.foreground)} on {tokenPath(pair.background)}</code>
            <span>{pair.ratios[mode]?.toFixed(2)}:1 · {matrixModes[mode]} · {pair.usage.length ? 'in use' : 'declared, unused'}</span>
          </li>)}</ul> : <p>{checked(summaries.light) || checked(summaries.dark) ? 'No checked pairs fail in either mode.' : 'No pairs have resolved ratios yet.'}</p> },
      ],
    },
    related: { meta: '3 links', description: 'Open the sources used to generate this document.', generated: [{
      id: 'sources', label: 'Colours workspace', source: 'Source · Foundations',
      body: <ul><li><a href={link('primitives')}>Primitives</a></li><li><a href={link('semantic')}>Semantic tokens</a></li>
        <li><a href={link('contrast')}>Contrast Matrix</a></li></ul>,
    }] },
  }
  return <DocsTemplate name="Colours" route={library ? coloursLibraryDoc : link('docs')} section={section}
    defaultSection={library ? 'overview' : 'accessibility'} docs={docs} starter={colourDocStarter} content={content}
    lastChange={lastChange && new Date(lastChange.updatedAt ?? lastChange.savedAt).toLocaleDateString()}
    {...(onChange ? { onChange, libraryHref: coloursLibraryDoc, historyHref: link('history') } : {})} />
}

export function PublishedColoursDocs({ workspace, section }: { workspace: WorkspaceDraft; section: string | undefined }) {
  const revision = publishedColourVersions(workspace.colourHistory)[0]
  if (!revision) return <section className="onboarding-panel"><h2>No published colour version yet</h2>
    <p>Colours documentation will appear here after a version is published.</p></section>
  return <ColoursDocs project={workspace.project} colours={revision.colours}
    bindings={revision.settings?.bindings ?? {}} names={revision.settings?.names} groups={revision.settings?.groups}
    exclusions={revision.settings?.excludedPairs} docs={revision.settings?.documentation} section={section} library />
}
