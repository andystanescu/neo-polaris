import { recordSetupCompletion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { ColourHistory, ColourWorkingDraft } from '../domain/colours.ts'
import type { TypographyDesign } from '../domain/typography.ts'
import type { DimensionsDraft } from '../domain/dimensions.ts'
import type { ElevationDraft } from '../domain/elevation.ts'
import type { Documentation } from '../domain/documentation.ts'
import type { SimpleFoundation } from '../domain/foundation-publication.ts'
import type { ComponentVersion } from '../domain/project.ts'
import type { IconSettings } from '../domain/icon-library.ts'
import type { Branding } from '../domain/branding.ts'
import type { FoundationValue } from '../domain/foundations.ts'
import { comparableFoundationValue } from '../domain/json-foundations.ts'
import { openTypography } from '../domain/typography.ts'
import { previewNavigator } from './preview-account.ts'
import { cleanWorkspaceTokenNames, type StoredTokenDrafts } from '../domain/token-name-cleanup.ts'
import { figmaFilterTagId, moveFilterTagGroupToPatterns } from '../domain/filter-tag-design.ts'

export const sessionKey = 'polaris.preview.session'
export const workspaceKey = 'polaris.preview.workspace'
type SaveWorkspaceOptions = { requirePersistence: true; importDrafts?: { branding?: Branding } }
export type SaveWorkspace = (draft: WorkspaceDraft, notice?: string, colourDraft?: ColourWorkingDraft | null,
  expectedColourHistory?: readonly ColourHistory[], options?: SaveWorkspaceOptions) => boolean
type StoredWorkspace = WorkspaceDraft & StoredTokenDrafts & { brandingDraft?: Branding | undefined }
export type ComponentWorkingDraft = { name: string; version: ComponentVersion; earlierFilterTagDraft?: true }
export const configuredFilterTagDraftKey = figmaFilterTagId + '/configured'
export type SimpleFoundationDraft = {
  values?: Readonly<Record<string, string | number | undefined>>
  documentation?: Documentation
  iconSettings?: IconSettings
}

export function readSession() {
  try { return localStorage.getItem(sessionKey) === previewNavigator.email } catch { return false }
}

export function writeSession(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(sessionKey, previewNavigator.email)
    else localStorage.removeItem(sessionKey)
  } catch { /* The current tab still tracks sign-in when storage is unavailable. */ }
}

export function clearWorkspace() {
  try {
    localStorage.removeItem(workspaceKey)
    return true
  } catch {
    return false
  }
}

function readStoredWorkspace(): StoredWorkspace | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(workspaceKey) ?? 'null')
    if (typeof saved?.name === 'string' && typeof saved.madeBy === 'string'
      && saved.project?.schemaVersion === 1 && saved.project.foundations && saved.project.entities && saved.project.versions) {
      return saved
    }
  } catch { /* An unreadable draft can be replaced through onboarding. */ }
}

export function readWorkspace(): WorkspaceDraft | undefined {
  let saved = readStoredWorkspace()
  if (!saved) return
  try {
    const normalized = cleanWorkspaceTokenNames(saved)
    const project = moveFilterTagGroupToPatterns(normalized.project)
    const cleaned = project === normalized.project ? normalized : { ...normalized, project }
    if (cleaned !== saved) {
      localStorage.setItem(workspaceKey, JSON.stringify(cleaned))
      saved = cleaned
    }
  } catch { /* Keep the saved workspace and its drafts together if storage cannot be updated. */ }
  const { colourDraft: _colourDraft, typographyDraft: _typographyDraft, dimensionsDraft: _dimensionsDraft,
    elevationDraft: _elevationDraft, simpleFoundationDrafts: _simpleFoundationDrafts, componentDrafts: _componentDrafts,
    brandingDraft: _brandingDraft, ...workspace } = saved
  const completed = recordSetupCompletion(workspace)
  if (completed !== workspace) saveWorkspace(completed)
  return completed
}

function currentWorkspace(workspace: WorkspaceDraft) {
  const stored = readStoredWorkspace()
  return stored?.name === workspace.name && stored.madeBy === workspace.madeBy ? stored : undefined
}

export function readColourDraft(workspace: WorkspaceDraft) {
  return currentWorkspace(workspace)?.colourDraft
}

export function writeColourDraft(workspace: WorkspaceDraft, colourDraft: ColourWorkingDraft | undefined) {
  const saved = currentWorkspace(workspace)
  if (!saved) return false
  try {
    localStorage.setItem(workspaceKey, JSON.stringify({ ...saved, colourDraft }))
    return true
  } catch { return false }
}

export function readTypographyDraft(workspace: WorkspaceDraft) {
  return currentWorkspace(workspace)?.typographyDraft
}

export function writeTypographyDraft(workspace: WorkspaceDraft, typographyDraft: TypographyDesign | undefined) {
  const saved = currentWorkspace(workspace)
  if (!saved) return false
  try {
    localStorage.setItem(workspaceKey, JSON.stringify({ ...saved, typographyDraft }))
    return true
  } catch { return false }
}

export function isWorkspaceDefined(workspace: WorkspaceDraft | undefined): workspace is WorkspaceDraft {
  if (!workspace) return false
  if (workspace.onboardingCompleted === true) return true
  const { foundations, entities, versions } = workspace.project
  // Older previews could leave an empty placeholder without recording onboarding completion.
  return Object.values(foundations).some(group => Object.keys(group).length > 0)
    || Object.keys(entities).length > 0 || Object.keys(versions).length > 0
}

export function readDimensionsDraft(workspace: WorkspaceDraft) {
  return currentWorkspace(workspace)?.dimensionsDraft
}

export function writeDimensionsDraft(workspace: WorkspaceDraft, dimensionsDraft: DimensionsDraft | undefined) {
  const saved = currentWorkspace(workspace)
  if (!saved) return false
  try {
    localStorage.setItem(workspaceKey, JSON.stringify({ ...saved, dimensionsDraft }))
    return true
  } catch { return false }
}

export function readElevationDraft(workspace: WorkspaceDraft) {
  return currentWorkspace(workspace)?.elevationDraft
}

export function writeElevationDraft(workspace: WorkspaceDraft, elevationDraft: ElevationDraft | undefined) {
  const saved = currentWorkspace(workspace)
  if (!saved) return false
  try {
    localStorage.setItem(workspaceKey, JSON.stringify({ ...saved, elevationDraft }))
    return true
  } catch { return false }
}

export function readSimpleFoundationDraft(workspace: WorkspaceDraft, category: SimpleFoundation) {
  return currentWorkspace(workspace)?.simpleFoundationDrafts?.[category]
}

export function readBrandingDraft(workspace: WorkspaceDraft) {
  return currentWorkspace(workspace)?.brandingDraft
}

export function writeBrandingDraft(workspace: WorkspaceDraft, brandingDraft: Branding | undefined) {
  const saved = currentWorkspace(workspace)
  if (!saved) return false
  try {
    localStorage.setItem(workspaceKey, JSON.stringify({ ...saved, brandingDraft }))
    return true
  } catch { return false }
}

export function writeSimpleFoundationDraft(workspace: WorkspaceDraft, category: SimpleFoundation, draft?: SimpleFoundationDraft) {
  const saved = currentWorkspace(workspace)
  if (!saved) return false
  const drafts = { ...saved.simpleFoundationDrafts }
  if (draft) drafts[category] = draft
  else delete drafts[category]
  try {
    localStorage.setItem(workspaceKey, JSON.stringify({ ...saved, simpleFoundationDrafts: drafts }))
    return true
  } catch { return false }
}

export function readComponentDraft(workspace: WorkspaceDraft, key: string) {
  return currentWorkspace(workspace)?.componentDrafts?.[key]
}

export function readComponentDrafts(workspace: WorkspaceDraft) {
  return currentWorkspace(workspace)?.componentDrafts
}

export function writeComponentDraft(workspace: WorkspaceDraft, key: string, draft?: ComponentWorkingDraft) {
  const saved = currentWorkspace(workspace)
  if (!saved) return false
  const drafts = { ...saved.componentDrafts }
  if (draft) drafts[key] = draft
  else delete drafts[key]
  try { localStorage.setItem(workspaceKey, JSON.stringify({ ...saved, componentDrafts: drafts })); return true } catch { return false }
}

export function saveWorkspace(workspace: WorkspaceDraft, draft?: ColourWorkingDraft | null, expectedColourHistory?: readonly ColourHistory[],
  options?: SaveWorkspaceOptions) {
  try {
    const previous = currentWorkspace(workspace)
    if (expectedColourHistory && JSON.stringify(previous?.colourHistory ?? []) !== JSON.stringify(expectedColourHistory)) return false
    const componentDrafts = previous?.componentDrafts && Object.fromEntries(Object.entries(previous.componentDrafts)
      .filter(([key]) => {
        const entityId = key === configuredFilterTagDraftKey ? figmaFilterTagId : key
        return key === 'new' || !previous.project.entities[entityId] || workspace.project.entities[entityId]
      }))
    const colourDraft = draft === undefined ? readColourDraft(workspace) : draft ?? undefined
    let typographyDraft = previous?.typographyDraft
    let simpleFoundationDrafts = previous?.simpleFoundationDrafts
    const importDrafts = options?.importDrafts
    if (importDrafts && previous) {
      const { foundations: before } = previous.project
      const { foundations: after } = workspace.project
      function rebase<T extends FoundationValue>(kind: 'typography' | 'icons',
        working: Readonly<Partial<Record<string, T>>>, baseline: Readonly<Partial<Record<string, T>>> | undefined,
        saved: Readonly<Partial<Record<string, T>>> | undefined) {
        const next = { ...working }
        const signature = (value: T | undefined) => value === undefined ? undefined : comparableFoundationValue(kind, value)
        for (const [token, value] of Object.entries(saved ?? {})) {
          if (signature(working[token]) === signature(baseline?.[token])) next[token] = value
        }
        return next
      }
      if (typographyDraft) typographyDraft = openTypography(
        rebase('typography', typographyDraft.styles, before.typography, after.typography) as TypographyDesign['styles'], typographyDraft.settings)
      const icons = simpleFoundationDrafts?.icons
      if (icons?.values) simpleFoundationDrafts = { ...simpleFoundationDrafts,
        icons: { ...icons, values: rebase<string | number>('icons', icons.values, before.icons, after.icons) } }
    }
    localStorage.setItem(workspaceKey, JSON.stringify({ ...recordSetupCompletion(workspace), colourDraft,
      typographyDraft, dimensionsDraft: readDimensionsDraft(workspace), elevationDraft: readElevationDraft(workspace),
      simpleFoundationDrafts, brandingDraft: importDrafts?.branding ?? previous?.brandingDraft, componentDrafts }))
    return true
  } catch {
    return false
  }
}
