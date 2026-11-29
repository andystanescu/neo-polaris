import { recordSetupCompletion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { NavigatorProfile } from './user-menu.tsx'

export const previewNavigator: NavigatorProfile = {
  name: 'Navigator Admin',
  email: 'navigator@example.com',
  role: 'Owner',
}

export const sessionKey = 'polaris.preview.session'
const workspaceKey = 'polaris.preview.workspace'
export type SaveWorkspace = (draft: WorkspaceDraft, notice?: string) => boolean

export function readSession() {
  try { return localStorage.getItem(sessionKey) === previewNavigator.email } catch { return false }
}

export function writeSession(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(sessionKey, previewNavigator.email)
    else localStorage.removeItem(sessionKey)
  } catch { /* The current tab still tracks sign-in when storage is unavailable. */ }
}

export function readWorkspace(): WorkspaceDraft | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(workspaceKey) ?? 'null')
    if (typeof saved?.name === 'string' && typeof saved.madeBy === 'string'
      && saved.project?.schemaVersion === 1 && saved.project.foundations && saved.project.entities && saved.project.versions) {
      const workspace = recordSetupCompletion(saved)
      if (workspace !== saved) saveWorkspace(workspace)
      return workspace
    }
  } catch { /* An unreadable draft can be replaced through onboarding. */ }
}

export function isWorkspaceDefined(workspace: WorkspaceDraft | undefined): workspace is WorkspaceDraft {
  if (!workspace) return false
  if (workspace.onboardingCompleted === true) return true
  const { foundations, entities, versions } = workspace.project
  // Older previews could leave an empty placeholder without recording onboarding completion.
  return Object.values(foundations).some(group => Object.keys(group).length > 0)
    || Object.keys(entities).length > 0 || Object.keys(versions).length > 0
}

export function saveWorkspace(workspace: WorkspaceDraft) {
  try {
    localStorage.setItem(workspaceKey, JSON.stringify(recordSetupCompletion(workspace)))
    return true
  } catch {
    return false
  }
}
