import type { Ref } from 'react'
import { brandingRoute, logoColourReview, logoPaints, type Branding, type LogoTokens } from '../domain/branding.ts'
import { foundationTokenLabel } from '../domain/catalogue.ts'
import type { Documentation } from '../domain/documentation.ts'
import { docDataTable } from './doc-generated-content.tsx'
import { DocsTemplate, type DocSectionsContent, type DocsDownload } from './docs-template.tsx'

export const brandingLibraryDoc = '#library/branding-doc'

export function BrandingDocs({ branding, tokens, section, onChange, downloadRef, lastChange }: {
  branding: Branding; tokens: LogoTokens; section: string | undefined
  onChange?: ((docs: Documentation) => void) | undefined; downloadRef?: Ref<DocsDownload>
  lastChange?: string
}) {
  const artwork = [['Full logo', branding.artwork.light], ['Small logo', branding.small], ['Dark override', branding.artwork.dark]] as const
  const rows = Array.from(logoPaints(branding), ([hex]) => {
    const { match, mapped, light, dark } = logoColourReview(hex, branding, tokens)
    return [hex, match === 'fixed' ? 'Fixed' : match && mapped ? foundationTokenLabel('colours', match.token) : 'Unresolved', light, dark]
  })
  const content: DocSectionsContent = {
    anatomy: { title: 'Logos', description: 'The artwork files, their dimensions and where to use each logo.',
      generatedAfterIntro: true, action: { label: 'Open Logos tab', href: brandingRoute },
      reviewKey: JSON.stringify(artwork.map(([label, asset]) => [label, asset?.id])),
      generated: [
        { id: 'files', label: 'Files', source: 'Logos', reference: true,
          ...docDataTable(['Artwork', 'Filename', 'Dimensions'], artwork.flatMap(([label, asset]) => asset ? [[label, asset.filename, asset.width + ' × ' + asset.height]] : []),
            'No logo files have been added.') },
      ],
    },
    variants: { title: 'Tokens & modes', description: 'Colour mappings and their resolved values for each appearance.',
      generatedEmpty: !rows.length, action: { label: 'Open Logos tab', href: brandingRoute },
      reviewKey: JSON.stringify(rows),
      generated: [{ id: 'logo-colours', label: 'Logo colours', source: 'Logos', reference: true,
        ...docDataTable(['Colour in the file', 'Token', 'Light', 'Dark'], rows, 'No logo colours have been detected.') }],
    },
  }
  return <DocsTemplate name="Branding" route={onChange ? brandingRoute + '/docs' : brandingLibraryDoc} section={section}
    docs={branding.documentation ?? {}} starter={{
      anatomy: [{ id: 'branding-logo-guide', label: 'Which logo to use',
        body: 'Use the **full logo** where there is room for the name. Use the **small mark** in browser tabs, compact navigation and other tight spaces. Keep the original proportions and give the mark enough clear space.' }],
    }} content={content} {...(onChange ? { onChange, libraryHref: brandingLibraryDoc, historyHref: brandingRoute + '/history' } : {})}
    {...(downloadRef ? { downloadRef } : {})} {...(lastChange ? { lastChange } : {})} />
}
