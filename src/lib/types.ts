/** Tekst jednej strony PDF i źródło, z którego pochodzi. */
export interface PageText {
  page: number
  text: string
  source: 'text' | 'ocr' | 'empty'
}

export type AnalysisStep = 'read' | 'ocr' | 'analyze' | 'verify' | 'done'

export interface Progress {
  step: AnalysisStep
  detail: string
}
