import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { useEffect, useState } from 'react'
import { Login } from './login.tsx'
import { Onboarding, WorkspaceHome } from './onboarding.tsx'
import { recordSetupCompletion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import { initializeTheme } from './theme.ts'
import { PolarisHelp } from './user-menu.tsx'
import { isWorkspaceDefined, previewNavigator, readSession, readWorkspace, saveWorkspace, sessionKey, writeSession } from './preview-session.ts'
import './tokens.css'
import './login.css'
import './onboarding.css'

const root = document.getElementById('root')
if (!root) throw new Error('Polaris root element is missing')

initializeTheme()

const previewParams = new URLSearchParams(window.location.search)
const replayOnboarding = previewParams.get('onboarding') === 'replay'
const skipOnboarding = previewParams.get('onboarding') === 'skip'

function restoreWorkspace() {
  return replayOnboarding ? undefined : readWorkspace()
}

function App() {
  const [signedIn, setSignedIn] = useState(readSession)
  const [workspace, setWorkspace] = useState(() => signedIn ? restoreWorkspace() : undefined)
  const [signedOut, setSignedOut] = useState(false)
  const [workspaceSaved, setWorkspaceSaved] = useState(true)
  const [definingWorkspace, setDefiningWorkspace] = useState(false)
  const [importingJson, setImportingJson] = useState(false)
  const definedWorkspace = isWorkspaceDefined(workspace) ? workspace : undefined

  useEffect(() => {
    function syncSession(event: StorageEvent) {
      if (event.key !== sessionKey && event.key !== null) return
      if (readSession()) {
        setWorkspace(restoreWorkspace())
        setWorkspaceSaved(true)
        setSignedOut(false)
        setSignedIn(true)
      } else {
        setSignedIn(false)
        setSignedOut(true)
        setWorkspace(undefined)
        setDefiningWorkspace(false)
        setImportingJson(false)
      }
    }
    window.addEventListener('storage', syncSession)
    return () => window.removeEventListener('storage', syncSession)
  }, [])

  function signIn() {
    function restoreSession() {
      setWorkspace(restoreWorkspace())
      setWorkspaceSaved(true)
      setSignedOut(false)
      setSignedIn(true)
      window.scrollTo(0, 0)
    }
    writeSession(true)
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      restoreSession()
      return
    }
    // Commit the destination before the browser captures its real header position.
    document.startViewTransition(() => { flushSync(restoreSession) })
  }

  function signOut() {
    writeSession(false)
    setSignedIn(false)
    setSignedOut(true)
    setWorkspace(undefined)
    setDefiningWorkspace(false)
    setImportingJson(false)
    window.scrollTo(0, 0)
  }

  function completeOnboarding(draft: WorkspaceDraft) {
    const completed = recordSetupCompletion({ ...draft, onboardingCompleted: true })
    setWorkspaceSaved(!replayOnboarding && saveWorkspace(completed))
    setWorkspace(completed)
    setDefiningWorkspace(false)
    setImportingJson(false)
  }

  function defineWorkspace() {
    window.location.hash = 'home'
    setDefiningWorkspace(true)
    window.scrollTo(0, 0)
  }

  if (!signedIn) return <Login onComplete={signIn} signedOut={signedOut} />
  if (importingJson && definedWorkspace) {
    return <Onboarding navigator={previewNavigator} onComplete={completeOnboarding} onSignOut={signOut}
      jsonImportWorkspace={definedWorkspace} onCancelImport={() => setImportingJson(false)} />
  }
  if (definedWorkspace || (!replayOnboarding && !definingWorkspace
    && (workspace || skipOnboarding || window.location.hash === '#home' || /^#(home|foundations|library)\/setup\//.test(window.location.hash)))) {
    return <WorkspaceHome navigator={previewNavigator} workspace={definedWorkspace} workspaceSaved={workspaceSaved}
      replayOnboarding={replayOnboarding} onDefineWorkspace={defineWorkspace} onSaveWorkspace={completeOnboarding}
      onImportJson={() => setImportingJson(true)} onSignOut={signOut} />
  }
  return <Onboarding navigator={previewNavigator} onComplete={completeOnboarding} onSignOut={signOut} />
}

createRoot(root).render(previewParams.has('help') ? <PolarisHelp /> : <App />)
