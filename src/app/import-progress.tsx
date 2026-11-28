import { useEffect, useState } from 'react'
import type { Project } from '../domain/project.ts'
import { emptyWorkspaceProject } from '../domain/workspace-import.ts'
import { ImportTaskRow } from './import-rows.tsx'
import type { ImportJob } from './onboarding-import.ts'

export function ImportProgress({ jobs, onReady, baseProject = emptyWorkspaceProject }: {
  jobs: ImportJob[]; onReady: (project: Project) => void; baseProject?: Project
}) {
  const [draft, setDraft] = useState(baseProject)
  const [position, setPosition] = useState(0)
  const [error, setError] = useState('')
  const [skipped, setSkipped] = useState<string[]>([])
  const current = jobs[position]
  const percentage = jobs.length ? Math.round(position / jobs.length * 100) : 100

  useEffect(() => {
    if (error) return
    if (!current) { onReady(draft); return }
    // Let the current task paint before transferring its group into the local draft.
    let workFrame = 0
    const paintFrame = requestAnimationFrame(() => {
      workFrame = requestAnimationFrame(() => {
        try {
          setDraft(current.run(draft))
          setPosition(position + 1)
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Try this task again or return to the previous step.')
        }
      })
    })
    return () => {
      cancelAnimationFrame(paintFrame)
      cancelAnimationFrame(workFrame)
    }
  }, [current, draft, error, onReady, position])

  return <section className="onboarding-panel">
    <div className="import-progress-meter">
      <h2>{current ? 'Import progress' : 'Draft ready'}</h2>
      <strong aria-hidden="true">{percentage}%</strong>
      <progress aria-label="Import progress" value={percentage} max={100} />
    </div>
    <ol className="onboarding-list" aria-label="Import tasks">
      {jobs.map((job, index) => {
        const status = skipped.includes(job.id) ? 'skipped' : index < position ? 'done'
          : index > position ? 'waiting' : error ? 'failed' : 'running'
        const detail = status === 'failed' ? error
          : status === 'done' && job.count ? `${job.count} ${job.count === 1 ? 'item' : 'items'} imported` : ''
        return <ImportTaskRow key={job.id} label={job.label} status={status} detail={detail}
          onRetry={() => setError('')}
          {...(!jobs.some(entry => entry.id === 'starter') && job.count > 0
            && jobs.filter(entry => entry.count > 0 && !skipped.includes(entry.id)).length > 1 ? {
            onSkip: () => {
              setSkipped([...skipped, job.id])
              setError('')
              setPosition(position + 1)
            },
          } : {})} />
      })}
    </ol>
    <p className="sr-only" role="status">{error && current ? `${current.label} failed. ${error}`
      : !current ? 'Import finished. Your draft is ready.' : ''}</p>
  </section>
}
