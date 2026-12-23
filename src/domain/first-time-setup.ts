import type { ColourToken } from './foundations.ts'
import type { ColourHistory, RampMethod, SemanticBindings } from './colours.ts'
import type { FigmaReport } from './figma-import.ts'
import type { Project } from './project.ts'
import type { SemanticGroupNames } from './semantic-colour-groups.ts'
import type { Documentation } from './documentation.ts'
import type { TypographySettings, TypographyVersion } from './typography.ts'
import type { DimensionSettings, DimensionVersion } from './dimensions.ts'
import type { ElevationVersion } from './elevation.ts'
import type { SimpleFoundationHistories } from './foundation-publication.ts'
import type { BrandingVersion } from './branding.ts'
import type { TokenNameConflict } from './token-name-cleanup.ts'
import type { ImportBaseline } from './workspace-import.ts'

export type WorkspaceDraft = {
  name: string
  madeBy: string
  project: Project
  colourLocks?: readonly ColourToken[]
  colourRampMethods?: Readonly<Partial<Record<string, RampMethod>>>
  excludedContrastPairs?: readonly string[]
  paletteNames?: Readonly<Partial<Record<string, string>>>
  semanticColourBindings?: SemanticBindings
  semanticGroupNames?: SemanticGroupNames
  colourHistory?: readonly ColourHistory[]
  colourDocumentation?: Documentation
  typographySettings?: TypographySettings
  typographyHistory?: readonly TypographyVersion[]
  dimensionsSettings?: DimensionSettings
  dimensionsHistory?: readonly DimensionVersion[]
  elevationHistory?: readonly ElevationVersion[]
  simpleFoundationHistory?: SimpleFoundationHistories
  brandingHistory?: readonly BrandingVersion[]
  figmaImports?: readonly FigmaReport[]
  tokenNameConflicts?: readonly TokenNameConflict[]
  importBaseline?: ImportBaseline
  pendingImportAssets?: readonly string[]
  importedCssComponents?: readonly string[]
  onboardingCompleted?: true
  firstTimeSetupCompleted?: true
  firstSystemVersion?: { savedAt: string; project: Project }
}

function hasContent(group: object | undefined) {
  return Object.values(group ?? {}).some(value => value != null && value !== '')
}

export function firstTimeSetup(workspace?: WorkspaceDraft) {
  const foundations = workspace?.project.foundations
  const steps = {
    workspace: Boolean(workspace?.name.trim() && workspace.madeBy.trim()),
    colours: hasContent(foundations?.colours),
    typography: hasContent(foundations?.typography),
    dimensions: hasContent(foundations?.spacing) && hasContent(foundations?.sizes) && hasContent(foundations?.radii),
    icons: hasContent(foundations?.icons),
    firstVersion: Boolean(workspace?.firstSystemVersion),
  }
  const completed = workspace?.firstTimeSetupCompleted === true || Object.values(steps).every(Boolean)
  return { steps, completed, showSection: !completed }
}

export function recordSetupCompletion(workspace: WorkspaceDraft): WorkspaceDraft {
  return !workspace.firstTimeSetupCompleted && firstTimeSetup(workspace).completed
    ? { ...workspace, firstTimeSetupCompleted: true }
    : workspace
}

export function saveFirstSystemVersion(workspace: WorkspaceDraft): WorkspaceDraft {
  if (workspace.firstSystemVersion) return recordSetupCompletion(workspace)
  return recordSetupCompletion({
    ...workspace,
    firstSystemVersion: { savedAt: new Date().toISOString(), project: structuredClone(workspace.project) },
  })
}
