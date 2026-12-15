// Kopiuje pliki OCR (worker, rdzeń WASM, modele językowe) z node_modules do public/ocr,
// żeby aplikacja na GitHub Pages nie zależała od zewnętrznego CDN. Uruchamiane przed dev i build.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const out = 'public/ocr'
mkdirSync(join(out, 'lang'), { recursive: true })

cpSync('node_modules/tesseract.js/dist/worker.min.js', join(out, 'worker.min.js'))

const core = 'node_modules/tesseract.js-core'
for (const file of readdirSync(core)) {
  if (/^tesseract-core(-simd|-relaxedsimd)?-lstm\.wasm\.js$/.test(file))
    cpSync(join(core, file), join(out, file))
}

for (const lang of ['pol', 'eng']) {
  const src = `node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`
  if (!existsSync(src)) throw new Error(`Brak modelu OCR: ${src}`)
  cpSync(src, join(out, 'lang', `${lang}.traineddata.gz`))
}
