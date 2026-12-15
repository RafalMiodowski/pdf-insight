export const MAX_FILE_BYTES = 10 * 1024 * 1024

export type FileCheck = { ok: true } | { ok: false; message: string }

/** Walidacja przed odczytem: typ, rozmiar i sygnatura „%PDF” (rozszerzenie można podmienić). */
export async function checkPdfFile(file: File): Promise<FileCheck> {
  const looksLikePdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!looksLikePdf)
    return { ok: false, message: 'To nie jest plik PDF. Wybierz plik z rozszerzeniem .pdf.' }
  if (file.size === 0) return { ok: false, message: 'Plik jest pusty.' }
  if (file.size > MAX_FILE_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1).replace('.', ',')
    return { ok: false, message: `Plik ma ${mb} MB. Maksymalny rozmiar to 10 MB.` }
  }
  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  if (String.fromCharCode(...header) !== '%PDF-') {
    return {
      ok: false,
      message: 'Plik ma rozszerzenie .pdf, ale jego zawartość nie jest dokumentem PDF.',
    }
  }
  return { ok: true }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}
