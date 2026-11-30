import { markdownLinks, markdownTable, markdownText } from '../domain/doc-markdown.ts'

export function docGuidance(steps: readonly string[], references: readonly { label: string; href: string }[] = []) {
  const list = steps.map((step, index) => `${index + 1}. ${markdownText(step)}`).join('\n')
  return {
    markdown: references.length ? list + '\n\n' + markdownLinks(references) : list,
    body: <>
      <ol>{steps.map(step => <li key={step}>{step}</li>)}</ol>
      {references.length > 0 && <ul>{references.map(({ label, href }) => <li key={href}><a href={href}>{label}</a></li>)}</ul>}
    </>,
  }
}

export function docDataTable(headers: readonly string[], rows: readonly (readonly (string | number)[])[], empty: string) {
  return {
    markdown: rows.length ? markdownTable(headers, rows) : empty,
    body: rows.length ? <div className="doc-table-wrap"><table className="doc-data-table">
      <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
      <tbody>{rows.map(([heading, ...cells], index) => <tr key={index}><th scope="row">{heading}</th>
        {cells.map((cell, column) => <td key={headers[column + 1]}>{cell}</td>)}</tr>)}</tbody>
    </table></div> : <p>{empty}</p>,
  }
}
