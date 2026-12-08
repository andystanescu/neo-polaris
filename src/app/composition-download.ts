import { compositionReactDownload as exportComposition } from '../domain/react-export.ts'
import css from './filter-tag.css?raw'
import check from './assets/icon-tag-check.svg?raw'
import remove from './assets/icon-tag-x.svg?raw'
import chevron from './assets/icon-tag-chevron.svg?raw'
import inputCss from './text-input-design.css?raw'
import eye from './assets/eye.svg?raw'
import eyeOff from './assets/icon-eye-off.svg?raw'
import alert from './assets/icon-alert-triangle.svg?raw'
import search from './assets/icon-search.svg?raw'
import clear from './assets/icon-x.svg?raw'

export function compositionReactDownload(...args: Parameters<typeof exportComposition>) {
  return exportComposition(args[0], args[1], args[2], args[3], args[4], { css, check, remove, chevron },
    { css: inputCss, eye, eyeOff, alert, search, clear }, args[7], args[8])
}
