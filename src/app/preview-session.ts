import type { WorkspaceDraft } from './onboarding.tsx'
import type { NavigatorProfile } from './user-menu.tsx'

export const previewNavigator: NavigatorProfile = {
  name: 'Navigator Admin',
  email: 'navigator@example.com',
  role: 'Owner',
}

export const sessionKey = 'polaris.preview.session'
const workspaceKey = 'polaris.preview.workspace'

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
      return saved
    }
  } catch { /* An unreadable draft can be replaced through onboarding. */ }
}

export function saveWorkspace(workspace: WorkspaceDraft) {
  try {
    localStorage.setItem(workspaceKey, JSON.stringify(workspace))
    return true
  } catch {
    return false
  }
}
