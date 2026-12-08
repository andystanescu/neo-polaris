import type { ReactNode } from 'react'
import arrowRight from './assets/icon-arrow-right.svg'
import './dependency-item.css'

export type DependencyItemStatus = 'ok' | 'behind' | 'problem' | 'broken'

export function DependencyItemBadge({ label, status = 'ok' }: { label: string; status?: DependencyItemStatus }) {
  return <span className="dependency-item-badge" data-status={status}>{label}</span>
}

export function DependencyItem({ name, type, detail, swatch, badge, status = 'ok', selected = false, icon, onSelect }: {
  name: string; type?: string | undefined; detail?: string | undefined; swatch?: string | undefined
  badge?: string | undefined; status?: DependencyItemStatus; selected?: boolean; icon?: ReactNode; onSelect: () => void
}) {
  return <button type="button" className="dependency-item" aria-pressed={selected} data-status={status} onClick={onSelect}>
    <span className="dependency-item-icon" aria-hidden="true">{icon ?? <img src={arrowRight} alt="" width={16} height={16} />}</span>
    <span className="dependency-item-copy">
      <span className="dependency-item-title">
        {type && <span className="dependency-item-type">{type}</span>}
        {swatch && <span className="dependency-item-swatch" style={{ backgroundColor: swatch }} aria-hidden="true" />}
        <strong title={name}>{name}</strong>
      </span>
      {detail && <span className="dependency-item-detail">{detail}</span>}
    </span>
    {badge && <DependencyItemBadge label={badge} status={status} />}
  </button>
}
