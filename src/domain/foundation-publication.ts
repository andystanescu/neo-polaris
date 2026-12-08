import { publishedColourVersions } from './colour-publication.ts'
import { resolveSemanticColours } from './colours.ts'
import { resolveDimensions } from './dimensions.ts'
import { elevationColours, elevationDarkStyles, missingElevationColour, publishedElevation, shadowCss } from './elevation.ts'
import type { WorkspaceDraft } from './first-time-setup.ts'
import type { Foundations } from './foundations.ts'
import type { Documentation } from './documentation.ts'
import type { IconSettings } from './icon-library.ts'

export type SimpleFoundation = 'icons' | 'breakpoints'
export type SimpleFoundationVersion<K extends SimpleFoundation> = {
  savedAt: string; publishedAt?: string; values: NonNullable<Foundations[K]>; documentation?: Documentation
  iconSettings?: IconSettings
}
export type SimpleFoundationHistories = { [K in SimpleFoundation]?: readonly SimpleFoundationVersion<K>[] }

export function publishedVersions<T extends { publishedAt?: string }>(history: readonly T[] = []) {
  return history.filter(version => version.publishedAt)
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
}

export function publishedFoundationState(workspace: WorkspaceDraft) {
  const colour = publishedColourVersions(workspace.colourHistory)[0]
  const typography = publishedVersions(workspace.typographyHistory)[0]
  const dimensions = publishedVersions(workspace.dimensionsHistory)[0]
  const elevation = publishedElevation(workspace.elevationHistory)[0]
  const icons = publishedVersions(workspace.simpleFoundationHistory?.icons)[0]
  const branding = publishedVersions(workspace.brandingHistory)[0]
  const bindings = colour?.settings?.bindings ?? {}
  const foundations: Foundations = {
    colours: resolveSemanticColours(colour?.colours ?? {}, bindings, 'light'),
    typography: typography?.styles ?? {},
    ...(dimensions ? resolveDimensions(dimensions.settings) : { spacing: {}, sizes: {}, radii: {} }),
    breakpoints: publishedVersions(workspace.simpleFoundationHistory?.breakpoints)[0]?.values ?? {},
    icons: icons?.values ?? {},
    elevation: elevation?.values ?? {},
  }
  // A published elevation snapshot owns its layer settings. Resolve named colours through the published colour release.
  const darkElevation = elevationDarkStyles(foundations, bindings, elevation)
  const colours = elevationColours(foundations)
  const { iconDetails: _workingIconDetails, ...project } = workspace.project
  return {
    project: { ...project, ...(icons?.iconSettings ? { iconDetails: icons.iconSettings.details } : {}),
      foundations: elevation ? { ...foundations, elevation: Object.fromEntries(elevation.entries.map(entry =>
      [entry.id, missingElevationColour(entry, colours) ? elevation.values?.[entry.id] ?? 'none' : shadowCss(entry, colours, 'light')])) } : foundations },
    bindings, darkElevation, typography, dimensions, colour, elevation, icons, branding,
  }
}
