import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { Login } from './login.tsx'
import { Onboarding, WorkspaceHome } from './onboarding.tsx'
import type { NavigatorProfile, WorkspaceDraft } from './onboarding.tsx'
import './tokens.css'
import './login.css'
import './onboarding.css'

const root = document.getElementById('root')
if (!root) throw new Error('Polaris root element is missing')

const preference = new URLSearchParams(window.location.search).get('theme')
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
function applyTheme() {
  document.documentElement.dataset.theme = preference === 'dark' || preference === 'light'
    ? preference
    : systemTheme.matches ? 'dark' : 'light'
}
applyTheme()
systemTheme.addEventListener('change', applyTheme)

const previewNavigator: NavigatorProfile = { name: 'Navigator Admin' }

function App() {
  const [navigator, setNavigator] = useState<NavigatorProfile>()
  const [workspace, setWorkspace] = useState<WorkspaceDraft>()
  if (!navigator) return <Login onComplete={() => setNavigator(previewNavigator)} />
  if (workspace) return <WorkspaceHome navigator={navigator} workspace={workspace} />
  return <Onboarding navigator={navigator} onComplete={setWorkspace} />
}

createRoot(root).render(<App />)
