import { recordSetupCompletion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { ColourHistory, ColourWorkingDraft } from '../domain/colours.ts'
import type { NavigatorProfile } from './user-menu.tsx'

export const previewNavigator: NavigatorProfile = {
  name: 'Navigator Admin',
  email: 'navigator@example.com',
  role: 'Owner',
}

export const sessionKey = 'polaris.preview.session'
const workspaceKey = 'polaris.preview.workspace'
export type SaveWorkspace = (draft: WorkspaceDraft, notice?: string, colourDraft?: ColourWorkingDraft | null,
  expectedColourHistory?: readonly ColourHistory[]) => boolean
type StoredWorkspace = WorkspaceDraft & { colourDraft?: ColourWorkingDraft }

export function readSession() {
  try { return localStorage.getItem(sessionKey) === previewNavigator.email } catch { return false }
}

export function writeSession(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(sessionKey, previewNavigator.email)
    else localStorage.removeItem(sessionKey)
  } catch { /* The current tab still tracks sign-in when storage is unavailable. */ }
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
  const saved = readStoredWorkspace()
  if (!saved) return
  const { colourDraft: _colourDraft, ...workspace } = saved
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

export function isWorkspaceDefined(workspace: WorkspaceDraft | undefined): workspace is WorkspaceDraft {
  if (!workspace) return false
  if (workspace.onboardingCompleted === true) return true
  const { foundations, entities, versions } = workspace.project
  // Older previews could leave an empty placeholder without recording onboarding completion.
  return Object.values(foundations).some(group => Object.keys(group).length > 0)
    || Object.keys(entities).length > 0 || Object.keys(versions).length > 0
}

export function saveWorkspace(workspace: WorkspaceDraft, draft?: ColourWorkingDraft | null, expectedColourHistory?: readonly ColourHistory[]) {
  try {
    if (expectedColourHistory && JSON.stringify(currentWorkspace(workspace)?.colourHistory ?? []) !== JSON.stringify(expectedColourHistory)) return false
    const colourDraft = draft === undefined ? readColourDraft(workspace) : draft ?? undefined
    localStorage.setItem(workspaceKey, JSON.stringify({ ...recordSetupCompletion(workspace), colourDraft }))
    return true
  } catch {
    return false
  }
}
