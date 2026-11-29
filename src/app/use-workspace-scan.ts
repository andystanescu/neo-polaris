import { useEffect, useRef, useState } from 'react'
import type { Project } from '../domain/project.ts'
import type { SemanticBindings } from '../domain/colours.ts'
import { scanWorkspace } from '../domain/health.ts'
import { useToast } from './toast.tsx'

type ScanState = { state: 'loading' | 'error' } |
  { state: 'ready'; result: ReturnType<typeof scanWorkspace> }

export function useWorkspaceScan(project: Project | undefined, bindings?: SemanticBindings) {
  const toast = useToast()
  const notification = useRef<number>(null)
  const [request, setRequest] = useState(0)
  const [scan, setScan] = useState<{ project: Project; bindings: SemanticBindings | undefined; request: number; outcome: ScanState }>()
  useEffect(() => {
    if (!project) {
      if (notification.current !== null) toast.dismiss(notification.current)
      notification.current = null
      setScan(undefined)
      return
    }
    const timer = window.setTimeout(() => {
      const id = notification.current
      notification.current = null
      try {
        const result = scanWorkspace(project, bindings)
        setScan({ project, bindings, request, outcome: { state: 'ready', result } })
        if (id !== null) toast.update(id, result.findings.length
          ? { tone: 'warning', title: 'Scan found issues',
            message: `Review ${result.findings.length === 1 ? '1 finding' : `${result.findings.length} findings`} on Home.` }
          : { tone: 'success', title: 'Workspace scan complete', message: 'No issues found.' })
      } catch {
        setScan({ project, bindings, request, outcome: { state: 'error' } })
        if (id !== null) toast.update(id, { tone: 'danger', title: 'Workspace scan failed', message: 'Use Run scan to try again.' })
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [project, bindings, request, toast])
  useEffect(() => () => { if (notification.current !== null) toast.dismiss(notification.current) }, [toast])
  const outcome = project && scan?.project === project && scan.bindings === bindings && scan.request === request ? scan.outcome : undefined
  return {
    state: project ? outcome?.state ?? 'loading' : 'empty',
    result: outcome?.state === 'ready' ? outcome.result : undefined,
    run: () => {
      if (!project || notification.current !== null) return
      notification.current = toast.show({ tone: 'progress', title: 'Scanning workspace' })
      setRequest(previous => previous + 1)
    },
  } as const
}
