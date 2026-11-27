import type { ComponentPropsWithRef } from 'react'

export function PolarisCompass(props: ComponentPropsWithRef<'svg'>) {
  return (
    <svg className="polaris-compass" width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true" {...props}>
      <g strokeWidth="2.5" strokeLinecap="round">
        <path className="polaris-compass-arc arc-ne" d="M23.5375 4.46249C26.6097 4.78538 29.4779 6.15342 31.6622 8.33776C33.8466 10.5221 35.2146 13.3903 35.5375 16.4625" />
        <path className="polaris-compass-arc arc-se" d="M35.5375 23.5375C35.2146 26.6097 33.8466 29.4779 31.6622 31.6622C29.4779 33.8466 26.6097 35.2146 23.5375 35.5375" />
        <path className="polaris-compass-arc arc-sw" d="M16.4625 35.5375C13.3903 35.2146 10.5221 33.8466 8.33777 31.6622C6.15342 29.4779 4.78539 26.6097 4.4625 23.5375" />
        <path className="polaris-compass-arc arc-nw" d="M4.4625 16.4625C4.78539 13.3903 6.15342 10.5221 8.33776 8.33776C10.5221 6.15342 13.3903 4.78538 16.4625 4.46249" />
      </g>
      <g className="polaris-compass-needle">
        <path d="M28.75 11.25L22.875 22.875L17.125 17.125L28.75 11.25Z" fill="var(--compass-orange)" />
        <path d="M11.25 28.75L17.125 17.125L22.875 22.875L11.25 28.75Z" fill="var(--compass-sand)" />
        <circle cx="20" cy="20" r="1.625" fill="#14213a" />
      </g>
    </svg>
  )
}
