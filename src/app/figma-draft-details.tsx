import type { FigmaDraft } from '../domain/project.ts'

export function FigmaDraftDetails({ source }: { source: FigmaDraft }) {
  return <>
    {source.description && <p>{source.description}</p>}
    <p><a href={source.url} target="_blank" rel="noreferrer">Open source in Figma</a></p>
    {(source.variants.length > 0 || source.variantCount !== undefined) && <div>
      <h3>Variants</h3>
      {source.variants.length ? <ul>{source.variants.map((name, index) => <li key={index}>{name}</li>)}</ul>
        : <p>{source.variantCount} variants in Figma</p>}
    </div>}
    {source.properties.length > 0 && <div><h3>Properties</h3><dl>
      {source.properties.map((property, index) => <div key={index}>
        <dt>{property.name}</dt><dd>{property.type}{property.options.length ? ' · ' + property.options.join(', ') : ''}
          {property.defaultValue !== undefined && ' · Default ' + JSON.stringify(property.defaultValue)}</dd>
      </div>)}
    </dl></div>}
    {source.references && <div><h3>References in the default Figma example</h3>
      <ul>{source.references.map(reference => <li key={reference.url}>
        <a href={reference.url} target="_blank" rel="noreferrer">{reference.name}</a>{reference.count !== 1 && ` ×${reference.count}`}
      </li>)}</ul>
    </div>}
  </>
}
