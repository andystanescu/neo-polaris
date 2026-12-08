import { useEffect, useState } from 'react'
import type { LogoAsset } from '../domain/branding.ts'
import { logoAssetData } from './branding-assets.ts'
import './branding.css'

export function useLogoArtwork(asset?: LogoAsset, colours?: Readonly<Record<string, string>>) {
  const paint = JSON.stringify(colours ?? {})
  const key = asset ? asset.id + paint : undefined
  const [image, setImage] = useState<{ key: string; url?: string }>()
  useEffect(() => {
    if (!asset || !key) return
    let current = true
    void logoAssetData(asset, JSON.parse(paint)).then(url => {
      if (current) setImage({ key, url })
    }).catch(() => { if (current) setImage({ key }) })
    return () => { current = false }
  }, [asset, key, paint])
  return image?.key === key ? image : undefined
}

export function LogoArtwork({ asset, alt, width, colours, silent }: {
  asset: LogoAsset; alt: string; width?: number | null | undefined; colours?: Readonly<Record<string, string>>; silent?: boolean
}) {
  const image = useLogoArtwork(asset, colours)
  if (!image) return silent ? null : <span>Loading logo…</span>
  if (!image.url) return silent ? null : <span>Logo artwork unavailable</span>
  return <img className="branding-artwork" src={image.url} alt={alt}
    width={asset.width} height={asset.height} style={{ width: width ?? undefined }} />
}
