import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist'
import type { TextItem } from 'pdfjs-dist/types/src/display/api'
// Import „?url” sprawia, że Vite kopiuje workera do builda i podaje poprawną ścieżkę
// także pod adresem /<repo>/ na GitHub Pages (typowa pułapka przy pdf.js).
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PageText } from './types'

GlobalWorkerOptions.workerSrc = workerUrl

/** Strona z mniej niż tyloma znakami (bez białych) uznawana jest za skan bez warstwy tekstowej. */
export const MIN_TEXT_CHARS = 25

export class PdfReadError extends Error {
  override name = 'PdfReadError'
}

export async function openPdf(
  data: ArrayBuffer,
): Promise<{ pdf: PDFDocumentProxy; close: () => Promise<void> }> {
  const task = getDocument({ data: new Uint8Array(data) })
  try {
    const pdf = await task.promise
    return { pdf, close: () => task.destroy() }
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    if (name === 'PasswordException')
      throw new PdfReadError('Plik PDF jest zabezpieczony hasłem. Usuń hasło i spróbuj ponownie.')
    throw new PdfReadError('Nie udało się odczytać pliku PDF. Plik może być uszkodzony.')
  }
}

function isTextItem(item: unknown): item is TextItem {
  return typeof item === 'object' && item !== null && 'str' in item
}

/** Odczyt warstwy tekstowej strona po stronie. */
export async function extractPages(
  pdf: PDFDocumentProxy,
  onPage?: (page: number, total: number) => void,
): Promise<PageText[]> {
  const pages: PageText[] = []
  for (let n = 1; n <= pdf.numPages; n++) {
    onPage?.(n, pdf.numPages)
    const page = await pdf.getPage(n)
    const content = await page.getTextContent()
    let text = ''
    for (const item of content.items) {
      if (!isTextItem(item)) continue
      text += item.str + (item.hasEOL ? '\n' : '')
    }
    text = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
    const meaningful = text.replace(/\s/g, '').length
    pages.push({ page: n, text, source: meaningful >= MIN_TEXT_CHARS ? 'text' : 'empty' })
    page.cleanup()
  }
  return pages
}
