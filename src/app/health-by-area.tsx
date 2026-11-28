import { PolarisCompass } from './polaris-compass.tsx'
import { HealthRow } from './health-row.tsx'
import type { HealthCounts } from '../domain/health.ts'

export type HealthArea = { id: string; label: string; counts: HealthCounts }
export function HealthByArea({ areas, scanning = false, failed = false, selected, onSelect }: {
  areas?: readonly HealthArea[]; scanning?: boolean; failed?: boolean; selected?: string; onSelect?: (id: string | undefined) => void
}) {
  return <section className="health-panel" aria-labelledby="health-title">
    <header><h2 id="health-title">Health by area</h2><span className="setup-badge" role="status">
      {failed ? 'Scan failed' : scanning ? 'Scanning…' : areas ? 'Latest scan' : 'No scan yet'}</span></header>
    {areas ? <><div className="health-columns" aria-hidden="true"><span>Area</span><span>Fails</span><span>Warn</span><span>Decide</span></div>
      <ul aria-label="Health by area">{areas.map(area => scanning ? <HealthRow key={area.id} area={area.label} state="scanning" />
        : <HealthRow key={area.id} area={area.label} counts={area.counts} selected={selected === area.id}
          onToggle={() => onSelect?.(selected === area.id ? undefined : area.id)} />)}</ul></>
      : <div className="health-empty"><span className="health-illustration"><PolarisCompass /></span>
        {failed ? <><h3>Couldn’t complete the scan</h3><p>Use Run scan to try again.</p></>
          : scanning ? <h3>Scanning the workspace</h3>
          : <><h3>No findings yet</h3><p>Health by area appears after the first scan.</p></>}</div>}
  </section>
}
