import { useEffect, useState } from 'react'
import type { Project } from '../domain/project.ts'
import { scanWorkspace } from '../domain/health.ts'

type ScanState = { state: 'loading' | 'error' } |
  { state: 'ready'; result: ReturnType<typeof scanWorkspace> }

export function useWorkspaceScan(project: Project | undefined) {
  const [request, setRequest] = useState(0)
  const [scan, setScan] = useState<{ project: Project; request: number; outcome: ScanState }>()
  useEffect(() => {
    if (!project) {
      setScan(undefined)
      return
    }
    const timer = window.setTimeout(() => {
      try {
        setScan({ project, request, outcome: { state: 'ready', result: scanWorkspace(project) } })
      } catch {
        setScan({ project, request, outcome: { state: 'error' } })
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [project, request])
  const outcome = project && scan?.project === project && scan.request === request ? scan.outcome : undefined
  return {
    state: project ? outcome?.state ?? 'loading' : 'empty',
    result: outcome?.state === 'ready' ? outcome.result : undefined,
    run: () => setRequest(previous => previous + 1),
  } as const
}
