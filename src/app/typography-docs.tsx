import type { Ref } from 'react'
import type { Documentation, DocStarter } from '../domain/documentation.ts'
import { markdownTable } from '../domain/doc-markdown.ts'
import { foundationTokenLabel } from '../domain/catalogue.ts'
import { typeCategory, typeFamily, typeStyleIds, typeStyleName, typographyRoles, type TypographyDesign } from '../domain/typography.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { DocsTemplate, type DocsDownload, type DocSectionsContent } from './docs-template.tsx'
import { docDataTable, docGuidance } from './doc-generated-content.tsx'
import { TypographyFonts } from './typography-components.tsx'
import { typographyScaleChecks } from './typography-scale.tsx'
import { typographyMetric } from './typography-styles.tsx'
import './typography.css'

export const typographyRoute = '#foundations/typography'
export const typographyLibraryDoc = '#library/typography-doc'

const starter: DocStarter = {
  overview: [{ id: 'intro', label: 'Overview', body: 'Typography defines the roles and measurements you can apply to headings, body copy and other text in your interface.' }],
  anatomy: [
    { id: 'intro', label: 'Intro', body: 'Categories follow a family role. Changing that role’s family updates its styles while retaining their metrics.' },
    { id: 'headings', label: 'Which heading to use', body: 'Use H1 for the page title, H2 for sections and H3 for panels. Pick the heading level by meaning before choosing its appearance.' },
  ],
  applying: [{ id: 'roles', label: 'Applying roles', body: 'Assign families to the roles used by your categories. Use an override only for a style with a distinct typeface.' }],
  usage: [{ id: 'use', label: 'Usage', body: 'Use the scale to establish a clear hierarchy. Test representative content at the sizes and reading distances your system supports.' }],
  examples: [{ id: 'levels', label: 'Choose by meaning', body: 'Use the corresponding section-heading style for each level. Keep heading levels in order.' }],
  content: [{ id: 'case', label: 'Content', body: 'Use sentence case for body text and functional labels. Reserve uppercase overlines for short text.' }],
  accessibility: [{ id: 'checks', label: 'Readability', body: 'Preview long and short strings. Review size, line height and the difference between adjacent headings.' }],
}

export function TypographyDocs({ design, section, onChange, lastChange, downloadRef }: {
  design: TypographyDesign; section: string | undefined; onChange?: (docs: Documentation) => void; lastChange?: string | undefined
  downloadRef?: Ref<DocsDownload>
}) {
  const { categories, roles, families, documentation } = design.settings
  const tokens = Object.keys(design.styles)
  const count = tokens.length
  const { steps, checks } = typographyScaleChecks(design)
  const outline = categories.flatMap(category => {
    const styles = typeStyleIds(design, category)
    return styles.length ? [{ category: category.name, styles: styles.map(id => typeStyleName(design, id) + ' ' + typographyMetric(design, id)) }] : []
  })
  const roleSummary = typographyRoles.map(role => ({
    role, family: roles[role] ?? 'No family', categories: categories.filter(category => category.role === role).map(category => category.name),
  }))
  const warnings = checks.filter(check => check.warning)
  const smallSteps = steps.filter(step => step.ratio < 1.15)
  const stepsSummary = steps.length ? 'All measured heading steps are at least 1.15×.' : 'Heading steps are available after styles are added.'
  const tokenId = (id: string) => 'typography/' + foundationTokenLabel('typography', id)
  const length = (value: number | undefined, unit: string) => value === undefined ? '—' : `${value}${unit}`
  const styleHeaders = ['Token ID', 'Category', 'Role', 'Resolved family', 'Size', 'Weight', 'Style', 'Line height', 'Tracking', 'Paragraph gap']
  const styleRows = new Map(tokens.map(id => {
    const style = design.styles[id]!
    const info = design.settings.styleSettings[id]
    const category = typeCategory(design, id)
    return [id, [tokenId(id), category.name, category.role, typeFamily(design, id)?.name ?? 'Unassigned',
      length(style.fontSize, ' px'), style.fontWeight ?? '—', style.fontStyle ?? '—',
      length(style.lineHeight, style.lineHeightUnit === 'px' ? ' px' : '× size'),
      length(style.letterSpacing, info?.trackingUnit ?? ' px'), length(info?.paragraphGap, ' px')]] as const
  }))
  const definedStyles = tokens.filter(id => typeFamily(design, id) && design.styles[id]?.fontSize !== undefined)
  const example = definedStyles.find(id => typeCategory(design, id).id === 'body') ?? definedStyles[0]
  const content: DocSectionsContent = {
    anatomy: { title: 'Scale', description: 'Styles and families update from the Typography editor. Heading guidance is editable.',
      generatedAfterIntro: true, meta: count + ' styles', generatedEmpty: !count, reviewKey: JSON.stringify([outline, roleSummary]),
      action: { label: 'Open Scale preview', href: typographyRoute + '/scale' },
      generated: [
        { id: 'scale', label: 'Type scale by category', source: 'Type scale', reference: true,
          markdown: outline.length ? markdownTable(['Category', 'Style'], outline.flatMap(entry =>
            entry.styles.map(style => [entry.category, style]))) : 'No styles in the scale yet.',
          body: outline.length
          ? <ul>{outline.map(entry => <li key={entry.category}><strong>{entry.category}</strong> · {entry.styles.join(', ')}</li>)}</ul>
          : <p>No styles in the scale yet.</p> },
        { id: 'roles', label: 'Family assignments by role', source: 'Family assignments', reference: true,
          markdown: markdownTable(['Role', 'Family', 'Categories'], roleSummary.map(entry =>
            [entry.role, entry.family, entry.categories.join(', ')])),
          body: <ul>
          {roleSummary.map(entry => <li key={entry.role}>{entry.role} · {entry.family}{entry.categories.length ? ' (' + entry.categories.join(', ') + ')' : ''}</li>)}</ul> },
        { id: 'steps', label: 'Steps to watch', source: 'Type scale checks', reference: true,
          markdown: smallSteps.length ? markdownTable(['Heading step', 'Ratio'], smallSteps.map(step => [step.name, step.ratio.toFixed(2)])) : stepsSummary,
          body: smallSteps.length
          ? <ul>{smallSteps.map(step => <li key={step.name}>{step.name} · {step.ratio.toFixed(2)}×</li>)}</ul>
          : <p>{stepsSummary}</p> },
      ] },
    variants: { title: 'Tokens & modes', meta: count + ' styles · ' + families.length + ' families', generatedEmpty: !count,
      reviewKey: JSON.stringify([...styleRows.values()]), generated: [
        { id: 'tokens', label: 'Typography style reference', source: 'Resolved type styles', reference: true,
          ...docDataTable(styleHeaders, [...styleRows.values()], 'No typography tokens are defined.') },
        { id: 'font-reference', label: 'Font families and fallback order', source: 'Family assignments', reference: true,
          ...docDataTable(['Family', 'Classification', 'Configured fallback'], families.map(family =>
            [family.name, family.kind, family.fallback || 'Use an equivalent generic family']), 'No font families are assigned.') },
      ] },
    applying: { generatedAfterIntro: true, generated: [
      { id: 'implement-type', label: 'Create reusable text styles in your system', source: 'Implementation guidance',
        ...docGuidance([
          'Load or otherwise make the listed families available under their documented names. Provide the weights and styles used by your text styles and verify that the fonts are licensed for your target environment.',
          'Create one reusable text style per token ID. Apply the resolved family listed for that style, including any overrides to the category role. Translate the configured fallback order to fonts available in your system.',
          'Convert source pixel values to your system’s logical type units. Apply line-height multipliers to the resolved font size. Keep percentage tracking proportional to the font size and use paragraph gap between paragraphs.',
          'A dash means the property is unset. Use the receiving system’s inherited or default setting. Resolve any unassigned family before using its text style.',
          'Attach styles to content by purpose. Preserve heading levels in the content structure and use appropriate styles for body copy, labels and code.',
        ]) },
      ...(example ? [{ id: 'type-example', label: 'Worked example · settings for one text style', source: 'Resolved type styles', reference: true,
        ...docDataTable(styleHeaders, [styleRows.get(example)!], '') }] : []),
    ] },
    accessibility: { description: 'Review the checks from Scale preview.', meta: warnings.length ? warnings.length + ' warnings' : 'Scale checks',
      generatedAfterIntro: true, reviewKey: JSON.stringify(checks), action: { label: 'Open Scale preview', href: typographyRoute + '/scale' },
      generated: [{ id: 'checks', label: 'Readability checks', source: 'Type scale checks', reference: true,
        markdown: count ? markdownTable(['Check', 'Value'], checks.map(check => [check.label, check.value])) : 'No styles to check yet.',
        body: count
        ? <ul>{checks.map(check => <li key={check.label}>{check.label} · {check.value}</li>)}</ul>
        : <p>No styles to check yet.</p> },
        { id: 'type-use', label: 'Verify text in the receiving system', source: 'Implementation guidance',
          ...docGuidance([
            'Use the scale checks as readability guidance. Verify that real content stays readable and operable when text is resized or spacing is overridden.',
            'Test short labels, long paragraphs, translations, narrow views and the fallback fonts that users will actually see. Check for clipping, overlap and unintentionally truncated text.',
            'Where WCAG 2.2 text-spacing requirements apply, test user overrides together. Check line height at 1.5× font size, spacing after paragraphs at 2×, letter spacing at 0.12× and word spacing at 0.16×.',
          ], [{ label: 'WCAG 2.2 text spacing', href: 'https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html' }]) },
      ] },
    related: { title: 'Integration checklist', generated: [{ id: 'integration', label: 'Before releasing the type styles', source: 'Implementation guidance',
      ...docGuidance([
        'Check each used family, weight and style on the target platform and compare fallback rendering.',
        'Verify heading order, readability and fit using representative content at the supported text sizes.',
        'Version the text styles and font dependencies with the receiving system. Review affected content when a font or metric changes.',
      ]) }] },
  }
  return <DocsTemplate name="Typography" route={onChange ? typographyRoute + '/docs' : typographyLibraryDoc} section={section}
    defaultSection="anatomy" docs={documentation} starter={starter} content={content} lastChange={lastChange} downloadRef={downloadRef}
    {...(onChange ? { onChange, libraryHref: typographyLibraryDoc, historyHref: typographyRoute + '/history' } : {})} />
}

export function PublishedTypographyDocs({ workspace, section }: { workspace: WorkspaceDraft; section: string | undefined }) {
  const version = workspace.typographyHistory?.filter(version => version.publishedAt)
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))[0]
  return version ? <><TypographyFonts families={version.settings.families} design={version} /><TypographyDocs design={version} section={section} /></>
    : <section className="onboarding-panel"><h2>Typography documentation</h2><p>Publish a Typography version to make its documentation available here.</p>
      <p><a href={typographyRoute + '/history'}>Open Typography history</a></p></section>
}
