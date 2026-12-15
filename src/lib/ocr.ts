import type { PDFDocumentProxy } from 'pdfjs-dist'

/** Maksymalna liczba stron OCR na dokument — OCR w przeglądarce trwa kilka sekund na stronę. */
export const MAX_OCR_PAGES = 5

/**
 * OCR stron bez warstwy tekstowej (skany) w przeglądarce, przez tesseract.js.
 * Plik nie opuszcza komputera użytkownika na tym etapie; do API trafia tylko rozpoznany tekst.
 * Biblioteka i model językowy ładowane są dopiero, gdy dokument faktycznie zawiera skan.
 */
export async function ocrPages(
  pdf: PDFDocumentProxy,
  pageNumbers: readonly number[],
  onPage?: (page: number, index: number, total: number) => void,
): Promise<Map<number, string>> {
  const results = new Map<number, string>()
  if (pageNumbers.length === 0) return results

  const { createWorker, OEM } = await import('tesseract.js')
  // Wszystkie pliki OCR serwujemy z własnej domeny (public/ocr), bez zewnętrznego CDN.
  const base = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href
  const worker = await createWorker(['pol', 'eng'], OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: `${base}lang`,
    gzip: true,
  })
  try {
    for (const [index, n] of pageNumbers.entries()) {
      onPage?.(n, index + 1, pageNumbers.length)
      const page = await pdf.getPage(n)
      const viewport = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport }).promise
      const { data } = await worker.recognize(canvas)
      results.set(n, data.text)
      page.cleanup()
      canvas.width = 0
      canvas.height = 0
    }
  } finally {
    await worker.terminate()
  }
  return results
}
