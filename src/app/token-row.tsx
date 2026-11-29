import { useId, type ReactNode } from 'react'
import './token-row.css'

export function TokenRow({ name, value, colour, href, highlighted }: {
  name: string; value: ReactNode; colour: string | undefined; href?: string; highlighted?: boolean
}) {
  const id = useId()
  const content = <>
    <span className="token-row-swatch" data-missing={!colour} style={{ backgroundColor: colour }} aria-hidden="true" />
    <span className="token-row-text">
      <code className="token-row-name" id={id + '-name'}>{name}</code>
      <code className="token-row-value" id={id + '-value'}>{value}</code>
    </span>
  </>
  return <li className="token-row" data-highlighted={highlighted}>
    {href ? <a className="token-row-body" href={href} aria-labelledby={id + '-name'} aria-describedby={id + '-value'}>{content}</a>
      : <div className="token-row-body">{content}</div>}
  </li>
}
