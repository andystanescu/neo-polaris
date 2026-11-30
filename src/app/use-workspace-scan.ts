import { useEffect, useRef, useState } from 'react'
import type { Project } from '../domain/project.ts'
import type { SemanticBindings } from '../domain/colours.ts'
import type { Documentation } from '../domain/documentation.ts'
import { scanWorkspace, type DocumentationIssue } from '../domain/health.ts'
import { useToast } from './toast.tsx'

type ScanState = { state: 'loading' | 'error' } |
  { state: 'ready'; result: ReturnType<typeof scanWorkspace> }

export function useWorkspaceScan(project: Project | undefined, bindings?: SemanticBindings, documentation?: Documentation,
  documentationIssues?: readonly DocumentationIssue[], excludedPairs?: readonly string[]) {
  const toast = useToast()
  const notification = useRef<number>(null)
  const [request, setRequest] = useState(0)
  const [scan, setScan] = useState<{ project: Project; bindings: SemanticBindings | undefined; documentation: Documentation | undefined;
    documentationIssues: readonly DocumentationIssue[] | undefined; excludedPairs: readonly string[] | undefined; request: number; outcome: ScanState }>()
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
        const result = scanWorkspace(project, bindings, documentation, documentationIssues, excludedPairs)
        setScan({ project, bindings, documentation, documentationIssues, excludedPairs, request, outcome: { state: 'ready', result } })
        const problems = result.totals.fails + result.totals.warnings
        if (id !== null) toast.update(id, problems
          ? { tone: 'warning', title: 'Scan found issues',
            message: `Review ${problems === 1 ? '1 finding' : `${problems} findings`} on Home.` }
          : { tone: 'success', title: 'Workspace scan complete', message: 'No issues found.' })
      } catch {
        setScan({ project, bindings, documentation, documentationIssues, excludedPairs, request, outcome: { state: 'error' } })
        if (id !== null) toast.update(id, { tone: 'danger', title: 'Workspace scan failed', message: 'Use Run scan to try again.' })
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [project, bindings, documentation, documentationIssues, excludedPairs, request, toast])
  useEffect(() => () => { if (notification.current !== null) toast.dismiss(notification.current) }, [toast])
  const matching = project && scan?.project === project && scan.bindings === bindings && scan.documentation === documentation &&
    scan.documentationIssues === documentationIssues && scan.excludedPairs === excludedPairs ? scan : undefined
  const outcome = matching?.request === request ? matching?.outcome : undefined
  return {
    state: project ? outcome?.state ?? 'loading' : 'empty',
    result: matching?.outcome.state === 'ready' ? matching.outcome.result : undefined,
    run: () => {
      if (!project || notification.current !== null) return
      notification.current = toast.show({ tone: 'progress', title: 'Scanning workspace' })
      setRequest(previous => previous + 1)
    },
  } as const
}
