import type { DocSectionId, DocStarter } from './documentation.ts'

const foundations = {
  Colours: { subject: 'colour roles', unit: 'colour space and opacity', use: 'Bind text, icons and surfaces to named roles and resolve them in the same appearance.', avoid: 'Choosing a foreground and a background independently of their actual contrast.', check: 'Measure text and control contrast on the actual surface in every supported appearance.', related: 'Coordinate foreground and edge colours with each surface’s elevation.' },
  Typography: { subject: 'text styles', unit: 'font sizes, weights and spacing units', use: 'Use named styles for headings, body text and labels, and preserve the document’s heading order.', avoid: 'Using visual size alone to determine the semantic level of a heading.', check: 'Test fallback fonts, text enlargement, spacing overrides and longer translations.', related: 'Use dimension tokens to give text enough space to wrap and resize.' },
  Dimensions: { subject: 'spacing, size and radius tokens', unit: 'logical measurement units', use: 'Bind a role to a named token and resolve its value from the shared scale.', avoid: 'Copying a scale value into a component when a named role already describes it.', check: 'Verify touch targets, readable spacing and nested corners on compact and enlarged layouts.', related: 'Test the scale alongside typography and responsive layout rules.' },
  Elevation: { subject: 'surface levels and shadow layers', unit: 'logical offsets, blur, spread and opacity', use: 'Use the lowest level that separates a surface from what sits behind it.', avoid: 'Using a decorative shadow to communicate the stacking order of surfaces.', check: 'Keep a visible edge when shadows are faint or suppressed and test overlapping surfaces in both appearances.', related: 'Use colour tokens for surfaces and edges and dimension tokens for corner radii.' },
  Icons: { subject: 'icon assets', unit: 'the source artwork’s view bounds and aspect ratio', use: 'Choose icons by meaning, then use a consistent size for icons with the same role.', avoid: 'Using an unfamiliar icon as the only label for an important action.', check: 'Give icon-only actions an accessible name and exclude decorative icons from accessibility output.', related: 'Pair icons with the appropriate size, text and colour tokens.' },
  Branding: { subject: 'logo assets', unit: 'file dimensions, aspect ratio and light and dark colour values', use: 'Use the full logo in spacious identity placements and the small mark at favicon sizes. Apply the colours that suit the actual surface.', avoid: 'Stretching the logo or using the full wordmark in a space meant for a small mark.', check: 'Use the organization’s name for meaningful logos and an empty text alternative when the same name is displayed beside the logo.', related: 'Keep themed logo assets in sync with the colour roles and fixed values defined in the logo reference.' },
  Breakpoints: { subject: 'responsive thresholds', unit: 'logical viewport or container widths', use: 'Choose a breakpoint when the content needs a different arrangement, then test at that threshold.', avoid: 'Using device names as a substitute for testing the space the content actually has.', check: 'Test reflow, zoom and keyboard order just below, at and above each threshold.', related: 'Review breakpoint changes against spacing, text and layout requirements.' },
}

export type FoundationDocName = keyof typeof foundations

export function foundationDocStarter(name: FoundationDocName, starter: DocStarter, hasGenerated: (id: DocSectionId) => boolean): DocStarter {
  const { subject, unit, use, avoid, check, related } = foundations[name]
  const sections: Record<DocSectionId, readonly [string, string]> = {
    overview: ['Purpose', `Use these ${subject} as shared definitions for your system. Keep a reference that explains which values are available and the roles they serve.`],
    anatomy: ['Reference structure', `Give each entry a stable identifier and record its value, including ${unit}. Document any aliases so consumers can resolve the same value from its source.`],
    variants: ['Variants and modes', `List the supported forms of the ${subject} and state when each applies. Record the default and how the receiving system should resolve an unavailable variant.`],
    building: ['Build a local reference', `1. Store the ${subject} in a shared place with their stable identifiers.\n2. Convert values to your system’s units or asset format while preserving their meaning.\n3. Test a representative use before rolling out changes.`],
    applying: ['Apply the foundation', `${use} Keep the reference identifier alongside any local name so the mapping can be checked later.`],
    using: ['Maintain the foundation', 'Review the affected uses before changing a shared value. Version the reference with each release and give consumers time to migrate when a role is retired.'],
    usage: ['Choose a role', use],
    examples: ['Use and avoid', `- **Do:** ${use}\n- **Avoid:** ${avoid}`],
    content: ['Naming and terminology', `Use short, descriptive names for ${subject}. Use the same names in implementation notes and keep units explicit wherever values are documented.`],
    accessibility: ['Accessibility checks', check],
    decisions: ['Decisions to record', `Record any unresolved choices about ${subject}, the affected uses, and the evidence needed to make a decision.`],
    related: ['Related foundations', related],
  }
  return Object.fromEntries((Object.entries(sections) as [DocSectionId, readonly [string, string]][]).flatMap(([id, [label, body]]) =>
    starter[id]?.some(block => block.body.trim()) ? [[id, starter[id]]] : hasGenerated(id) ? []
      : [[id, [{ id: 'starter-' + id, label, body }]]]))
}
