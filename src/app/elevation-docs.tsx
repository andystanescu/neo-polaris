import type { Ref } from 'react'
import { elevationPath, elevationSurfaceLabel, darkSurfaceColor, type ElevationEntry, type ElevationVersion } from '../domain/elevation.ts'
import { changedDocSections, type DocStarter, type Documentation } from '../domain/documentation.ts'
import { DocsTemplate, type DocsDownload, type DocSectionsContent } from './docs-template.tsx'
import { docDataTable, docGuidance } from './doc-generated-content.tsx'
import type { ElevationColours } from './elevation-components.tsx'
import { formatHistoryDate } from './history-components.tsx'

const starter: DocStarter = {
  overview: [{ id: 'intro', label: 'Purpose', body: 'Elevation shows how surfaces relate. Use the ordered scale for surfaces such as cards, floating menus and overlays. Use decorative effects for emphasis.' }],
  usage: [{ id: 'usage', label: 'Choosing a level', body: 'Choose the lowest level that distinguishes a surface from what sits behind it. Use the same token for surfaces with the same role and test it in context.' }],
}

export function ElevationDocs({ route, section, entries, colours, docs, history, downloadRef, onChange }: {
  route: string; section: string | undefined; entries: readonly ElevationEntry[]; colours: ElevationColours
  docs: Documentation; history: readonly ElevationVersion[]; downloadRef: Ref<DocsDownload>
  onChange: (docs: Documentation) => void
}) {
  const ordered = [...entries].sort((a, b) => (a.level ?? Infinity) - (b.level ?? Infinity))
  const levels = ordered.filter(entry => entry.level !== undefined)
  const content: DocSectionsContent = {
    anatomy: { title: 'Scale', generated: [{
      id: 'scale', label: 'Elevation levels', source: 'Level settings', reference: true,
      ...docDataTable(['Token', 'Level', 'Role', 'Visible layers', 'Dark surface', 'Dark shadow multiplier'],
        levels.map(entry => [elevationPath(entry.id), entry.level!, entry.name,
          entry.original && !entry.layers.length && entry.original !== 'none' ? 'See imported values' : entry.layers.filter(layer => !layer.hidden).length,
          entry.darkSurface ? elevationSurfaceLabel(entry.darkSurface) + ' · ' + darkSurfaceColor(entry, colours) : 'Use the surface’s own colour',
          entry.darkOpacity + '×']), 'No ordered levels have been defined.'),
    }] },
    variants: { title: 'Tokens and modes', generated: [
      { id: 'layers', label: 'Shadow layer values', source: 'Visible shadow layers', reference: true,
        ...docDataTable(['Token', 'Layer', 'Type', 'X', 'Y', 'Blur', 'Spread', 'Colour', 'Opacity'],
          ordered.flatMap(entry => entry.layers.filter(layer => !layer.hidden).map((layer, index) => [
            elevationPath(entry.id), index + 1, layer.inset ? 'Inner' : 'Outer', layer.x + ' px', layer.y + ' px',
            layer.blur + ' px', layer.spread + ' px', colours[layer.colour] ? elevationSurfaceLabel(layer.colour) + ' · ' + colours[layer.colour] : layer.colour, layer.opacity + '%',
          ])), 'No visible shadow layers have been defined.') },
      { id: 'effects', label: 'Decorative effects', source: 'Effect settings', reference: true,
        ...docDataTable(['Token', 'Name', 'Dark surface override', 'Dark shadow multiplier'], ordered.filter(entry => entry.level === undefined)
          .map(entry => [elevationPath(entry.id), entry.name, entry.darkSurface ? darkSurfaceColor(entry, colours) : 'Use the surface’s own colour',
            entry.darkOpacity + '×']), 'No decorative effects have been defined.') },
      ...(ordered.some(entry => entry.original && !entry.layers.length && entry.original !== 'none') ? [{
        id: 'imported', label: 'Imported shadow values', source: 'Imported tokens', reference: true,
        ...docDataTable(['Token', 'Original notation'], ordered.flatMap(entry => entry.original && !entry.layers.length && entry.original !== 'none'
          ? [[elevationPath(entry.id), entry.original]] : []), ''),
      }] : []),
    ] },
    building: { generated: [{ id: 'render', label: 'Translate shadow layers', source: 'Implementation guidance',
      ...docGuidance([
        'Store each token name with its ordered layer values and dark-mode settings. Convert the reference pixel sizes to the logical units used by your renderer.',
        'Composite the first layer on top of later layers. If your renderer paints back to front, apply the listed layers in reverse order. Omit layers that are hidden.',
        'For imported values expressed in another notation, translate each offset, blur, spread, colour and opacity into your renderer’s equivalent. Compare the result against a reference surface.',
      ]) }] },
    applying: { generated: [{ id: 'appearance', label: 'Apply light and dark appearances', source: 'Implementation guidance',
      ...docGuidance([
        'In light appearance, use the component’s normal surface and apply each layer at the listed opacity.',
        'In dark appearance, use the token’s dark surface colour when one is defined. Multiply each layer’s opacity by the token’s dark multiplier and cap it at 100%.',
        'Keep a visible surface edge. Check examples over the canvas and over another surface, where shadows behave differently.',
      ]) }] },
    using: { generated: [{ id: 'maintain', label: 'Maintain a stable scale', source: 'Implementation guidance',
      ...docGuidance([
        'Keep token identifiers stable. Add a new numbered level at the top of the scale and migrate consumers before retiring a token.',
        'For adjacent levels, check that both the vertical offset and blur of the first visible layer increase.',
        'Version the token reference with the implementation so consumers can distinguish reviewed changes from work in progress.',
      ]) }] },
    examples: { generated: [{ id: 'roles', label: 'Put depth to work', source: 'Usage guidance',
      ...docDataTable(['Surface', 'Use', 'Avoid'], [
        ['Flat surface', 'Use a visible edge to define the surface.', 'Adding a shadow solely to separate content on the same plane.'],
        ['Menu over a card', 'Use a stronger level for the menu than for the card.', 'Applying the same level to overlapping surfaces that need to be distinguishable.'],
        ['Decorative glow', 'Use it to emphasize an element.', 'Treating the glow as a numbered level or using it to communicate stacking.'],
      ], '') }] },
    content: { generated: [{ id: 'names', label: 'Name tokens and levels', source: 'Usage guidance',
      ...docGuidance(['Use short role names such as Card or Floating and give decorative effects distinct names.',
        'Refer to tokens by their stable identifiers in implementation notes. Record the intended surface role and the appearance being tested.']) }] },
    accessibility: { generated: [{ id: 'checks', label: 'Keep surface boundaries visible', source: 'Accessibility guidance',
      ...docGuidance([
        'Keep a visible border or edge on raised surfaces so that they remain distinguishable when shadows are faint or suppressed in high-contrast modes.',
        'Check dark surface separation independently from text and control contrast. Use the elevation scale’s 1.2:1 surface-to-canvas check for raised levels and assess text and controls against their applicable accessibility requirements.',
        'Use clear labels and focus indicators for interactive surfaces. Respect reduced-motion preferences when elevation changes are animated.',
      ]) }] },
    related: { generated: [{ id: 'related', label: 'Coordinate with other tokens', source: 'Implementation guidance',
      ...docGuidance([
        'Resolve surface and edge colours from the consuming system’s colour tokens, including their light and dark equivalents.',
        'Use dimension tokens for corner radius and spacing. Define draw order separately, so changes to a shadow do not change which surface sits in front.',
      ]) }] },
  }
  const lastChange = history.find((version, index) =>
    changedDocSections(history[index + 1]?.documentation, version.documentation).some(entry => entry.id === (section ?? 'overview')))
  return <DocsTemplate name="Elevation" route={route} section={section} docs={docs} starter={starter} content={content}
    downloadRef={downloadRef} historyHref="#foundations/elevation/history"
    lastChange={lastChange && formatHistoryDate(lastChange.savedAt)} onChange={onChange} />
}
