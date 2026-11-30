import type { ReactDownload } from '../domain/react-export.ts'

export function downloadFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadReact({ name, source }: ReactDownload) {
  downloadFile(name, source, 'text/plain')
}

