import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { useEffect, useState } from 'react'
import { Login } from './login.tsx'
import { Onboarding, WorkspaceHome } from './onboarding.tsx'
import { recordSetupCompletion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { ColourWorkingDraft } from '../domain/colours.ts'
import type { ReviewedJsonFile, ReviewedJsonImport } from '../domain/workspace-import.ts'
import { initializeTheme } from './theme.ts'
import { PolarisHelp } from './user-menu.tsx'
import { ToastProvider, useToast } from './toast.tsx'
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
  const toast = useToast()
  const [signedIn, setSignedIn] = useState(readSession)
  const [workspace, setWorkspace] = useState(() => signedIn ? restoreWorkspace() : undefined)
  const [workspaceSaved, setWorkspaceSaved] = useState(true)
  const [definingWorkspace, setDefiningWorkspace] = useState(false)
  const [jsonImport, setJsonImport] = useState<ReviewedJsonImport>()
  const [returnToImport, setReturnToImport] = useState<ReviewedJsonFile[]>()
  const definedWorkspace = isWorkspaceDefined(workspace) ? workspace : undefined

  useEffect(() => {
    function syncSession(event: StorageEvent) {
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

  function completeOnboarding(draft: WorkspaceDraft, notice = definedWorkspace ? 'Changes saved' : 'Workspace created',
    colourDraft?: ColourWorkingDraft | null) {
    const completed = recordSetupCompletion({ ...draft, onboardingCompleted: true })
    const saved = !replayOnboarding && saveWorkspace(completed, colourDraft)
    if (!saved && !replayOnboarding && colourDraft !== undefined) {
      toast.show({ tone: 'danger', title: 'Colour version could not be saved',
        message: 'Your working draft is still open. Try saving again.' })
      return false
    }
    setWorkspaceSaved(saved)
    if (saved) toast.show({ tone: 'success', title: notice })
    else if (replayOnboarding) toast.show({ tone: 'info', title: 'Preview updated', message: 'Changes apply to this preview session.' })
    else toast.show({ tone: 'danger', title: 'Changes could not be saved',
      message: 'Your changes are available in this tab. Keep it open to avoid losing them.', stacked: true })
    setWorkspace(completed)
    setDefiningWorkspace(false)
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
    return <Onboarding navigator={previewNavigator} onComplete={completeOnboarding} onSignOut={signOut}
      jsonImportWorkspace={definedWorkspace} initialImport={jsonImport}
      onReturnToImport={() => { setJsonImport(undefined); setReturnToImport(jsonImport.files) }} />
  }
  if (definedWorkspace || (!replayOnboarding && !definingWorkspace
    && (workspace || skipOnboarding || window.location.hash === '#home' || /^#(home|foundations|library)\/setup\//.test(window.location.hash)))) {
    return <WorkspaceHome navigator={previewNavigator} workspace={definedWorkspace} workspaceSaved={workspaceSaved}
      replayOnboarding={replayOnboarding} onDefineWorkspace={defineWorkspace} onSaveWorkspace={completeOnboarding}
      onImportJson={setJsonImport} returnToImport={returnToImport} onImportDialogOpened={() => setReturnToImport(undefined)}
      onSignOut={signOut} />
  }
  return <Onboarding navigator={previewNavigator} onComplete={completeOnboarding} onSignOut={signOut} />
}

createRoot(root).render(<ToastProvider>{previewParams.has('help') ? <PolarisHelp /> : <App />}</ToastProvider>)
