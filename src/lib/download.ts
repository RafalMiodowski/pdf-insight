import type { InsightResult } from './schema'

export function resultFileName(result: InsightResult): string {
  const base = result.document.fileName.replace(/\.pdf$/i, '').replace(/[^\p{L}\p{N}._-]+/gu, '_')
  return `${base || 'dokument'}.insight.json`
}

export function downloadJson(result: InsightResult): void {
  const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = resultFileName(result)
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
