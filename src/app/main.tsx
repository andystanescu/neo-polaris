import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { useEffect, useState } from 'react'
import { Login } from './login.tsx'
import { Onboarding, WorkspaceHome } from './onboarding.tsx'
import { recordSetupCompletion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { ReviewedJsonFile, ReviewedJsonImport } from '../domain/workspace-import.ts'
import { initializeTheme } from './theme.ts'
import { PolarisHelp } from './user-menu.tsx'
import { ToastProvider, useToast } from './toast.tsx'
import { previewNavigator } from './preview-account.ts'
import { clearWorkspace, isWorkspaceDefined, readSession, readWorkspace, saveWorkspace, sessionKey, workspaceKey, writeSession, type SaveWorkspace } from './preview-session.ts'
import './tokens.css'
import './login.css'
import './onboarding.css'
import './workspace-side-panels.css'

const root = document.getElementById('root')
if (!root) throw new Error('Polaris root element is missing')

initializeTheme()

const previewParams = new URLSearchParams(window.location.search)
const replayOnboarding = previewParams.get('onboarding') === 'replay'
const skipOnboarding = previewParams.get('onboarding') === 'skip'
const emptySetupHash = '#start-empty'

function restoreWorkspace() {
  return replayOnboarding ? undefined : readWorkspace()
}

function App() {
  const toast = useToast()
  const [signedIn, setSignedIn] = useState(readSession)
  const [workspace, setWorkspace] = useState(() => signedIn ? restoreWorkspace() : undefined)
  const [workspaceSaved, setWorkspaceSaved] = useState(true)
  const [definingWorkspace, setDefiningWorkspace] = useState(false)
  const [startingEmpty, setStartingEmpty] = useState(() => window.location.hash === emptySetupHash)
  const [jsonImport, setJsonImport] = useState<ReviewedJsonImport>()
  const [returnToImport, setReturnToImport] = useState<ReviewedJsonFile[]>()
  const definedWorkspace = isWorkspaceDefined(workspace) ? workspace : undefined
  useEffect(() => {
    function syncSession(event: StorageEvent) {
      if (event.key === workspaceKey && event.newValue === null && !replayOnboarding && readSession()) {
        startEmptySetup()
        return
      }
      if (event.key !== sessionKey && event.key !== null) return
      if (readSession()) {
        setWorkspace(restoreWorkspace())
        setWorkspaceSaved(true)
        setSignedIn(true)
      } else {
        setSignedIn(false)
        toast.show({ tone: 'info', title: 'Signed out' })
        setWorkspace(undefined)
        setDefiningWorkspace(false)
        setJsonImport(undefined)
        setReturnToImport(undefined)
      }
    }
    window.addEventListener('storage', syncSession)
    return () => window.removeEventListener('storage', syncSession)
  }, [toast])

  function startEmptySetup() {
    setWorkspace(undefined)
    setWorkspaceSaved(true)
    setDefiningWorkspace(true)
    setStartingEmpty(true)
    setJsonImport(undefined)
    setReturnToImport(undefined)
    window.location.hash = emptySetupHash
    window.scrollTo(0, 0)
  }

  function resetWorkspace() {
    if (!replayOnboarding && !clearWorkspace()) {
      toast.show({ tone: 'danger', title: 'Workspace could not be cleared', message: 'Check the browser’s storage settings and try again.' })
      return false
    }
    if (!replayOnboarding) {
      void import('./branding-assets.ts').then(({ clearStoredLogoAssets }) => clearStoredLogoAssets()).catch(() => {
        toast.show({ tone: 'danger', title: 'Stored logo files could not be removed' })
      })
    }
    startEmptySetup()
    toast.show({ tone: 'success', title: 'Workspace cleared' })
    return true
  }

  function signIn() {
    function restoreSession() {
      setWorkspace(restoreWorkspace())
      setWorkspaceSaved(true)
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
    toast.show({ tone: 'info', title: 'Signed out' })
    setWorkspace(undefined)
    setDefiningWorkspace(false)
    setJsonImport(undefined)
    setReturnToImport(undefined)
    window.scrollTo(0, 0)
  }

  const completeOnboarding: SaveWorkspace = (draft, notice = definedWorkspace ? 'Changes saved' : 'Workspace created',
    colourDraft, expectedColourHistory, options) => {
    const completed = recordSetupCompletion({ ...draft, onboardingCompleted: true })
    const saved = !replayOnboarding && saveWorkspace(completed, colourDraft, expectedColourHistory, options)
    if (!saved && !replayOnboarding && options?.requirePersistence) return false
    if (!saved && !replayOnboarding && (colourDraft !== undefined || expectedColourHistory)) {
      toast.show({ tone: 'danger', title: 'Colour version could not be updated',
        message: 'If History changed in another tab, refresh to see the latest versions.' })
      return false
    }
    setWorkspaceSaved(saved)
    if (saved) toast.show({ tone: 'success', title: notice })
    else if (replayOnboarding) toast.show({ tone: 'info', title: 'Preview updated', message: 'Changes apply to this preview session.' })
    else toast.show({ tone: 'danger', title: 'Changes could not be saved',
      message: 'Your changes are available in this tab. Keep it open to avoid losing them.', stacked: true })
    setWorkspace(completed)
    setDefiningWorkspace(false)
    setStartingEmpty(false)
    if (window.location.hash === emptySetupHash) window.location.hash = 'home'
    setJsonImport(undefined)
    return saved || replayOnboarding
  }

  function defineWorkspace() {
    window.location.hash = 'home'
    setDefiningWorkspace(true)
    window.scrollTo(0, 0)
  }

  if (!signedIn) return <Login onComplete={signIn} />
  if (jsonImport && definedWorkspace) {
    return <Onboarding key="import" navigator={previewNavigator} onComplete={completeOnboarding} onSignOut={signOut} onClearWorkspace={resetWorkspace}
      jsonImportWorkspace={definedWorkspace} initialImport={jsonImport}
      onReturnToImport={() => { setJsonImport(undefined); setReturnToImport(jsonImport.files) }} />
  }
  if (definedWorkspace || (!replayOnboarding && !definingWorkspace && !startingEmpty
    && (workspace || skipOnboarding || window.location.hash === '#home' || /^#(home|foundations|library)\/setup\//.test(window.location.hash)))) {
    return <WorkspaceHome navigator={previewNavigator} workspace={definedWorkspace} workspaceSaved={workspaceSaved}
      replayOnboarding={replayOnboarding} onDefineWorkspace={defineWorkspace} onSaveWorkspace={completeOnboarding}
      onImportJson={setJsonImport} returnToImport={returnToImport} onImportDialogOpened={() => setReturnToImport(undefined)}
      onSignOut={signOut} onClearWorkspace={definedWorkspace ? resetWorkspace : undefined} />
  }
  return <Onboarding key="setup" navigator={previewNavigator} onComplete={completeOnboarding} onSignOut={signOut} startEmpty={startingEmpty} />
}

createRoot(root).render(<ToastProvider>{previewParams.has('help') ? <PolarisHelp /> : <App />}</ToastProvider>)
