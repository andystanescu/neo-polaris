import type { FigmaReport } from '../domain/figma-import.ts'

export function FigmaImportReport({ report }: { report: FigmaReport }) {
  return <section aria-label="Figma import results">
    <h3>{report.name}</h3>
    <p>{report.patterns === undefined ? `${report.tokens} new tokens · ${report.components} new component drafts`
      : `${report.components} new component drafts · ${report.patterns} new pattern drafts · ${report.layouts ?? 0} new layout drafts`}</p>
    {Boolean(report.retained) && <p>{report.retained} existing {report.retained === 1 ? 'entry' : 'entries'} kept.</p>}
    <p><a href={report.url} target="_blank" rel="noreferrer">Open source in Figma</a></p>
    {report.findings.length > 0 && <details>
      <summary>{report.findings.length} findings to review</summary>
      <ul>{report.findings.map((finding, index) => <li key={index}>
        <strong>{finding.severity}</strong> {finding.message}
      </li>)}</ul>
    </details>}
  </section>
}
