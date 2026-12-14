export const supportedLanguages = ["en", "tr"] as const

export type Language = (typeof supportedLanguages)[number]

export type Dictionary = {
  appTitle: string
  /** Browser tab title */
  documentTitle: string
  /** `meta name="description"` for SEO and link previews */
  metaDescription: string
  appSubtitle: string
  languageLabel: string
  themeLabel: string
  themeLight: string
  themeDark: string
  stepLabel: string
  ofLabel: string
  nextButton: string
  backButton: string
  skipButton: string
  finishButton: string
  restartButton: string
  restartConfirmTitle: string
  restartConfirmBody: string
  restartConfirmAction: string
  restartCancel: string
  shareButton: string
  shareCopied: string
  shareNote: string
  /** `{traits}` is the list of answered sensitive questions left out of the link. */
  shareOmitsSensitive: string
  selectPrompt: string
  noSearchResult: string
  resultTitle: string
  resultDescription: string
  estimatedPeople: string
  /** `{n}` is the rounded people-per-one-match figure. */
  oneInLabel: string
  /** `{country}` and `{year}` */
  estimateScope: string
  confidenceLabel: string
  confidenceLow: string
  confidenceMedium: string
  confidenceHigh: string
  rangeLabel: string
  rangeHint: string
  assumptionsTitle: string
  /** `{country}`, `{year}`, `{alpha}` */
  assumptionsBody: string
  countryStepTitle: string
  countryStepBody: string
  continueButton: string
  loadingCountry: string
  datasetLoadError: string
  syntheticTraitNote: string
  syntheticExcludedNote: string
  sourceLabel: string
  yearLabel: string
  choicesSoFarTitle: string
  skippedStepLabel: string
  progressPersistHint: string
  noAnswersYet: string
  liveEstimateTitle: string
  /** Tahmin notu: hiç özellik seçilmediğinde. `{country}` */
  estimateNoteBaseline: string
  /** Tahmin notu: sonuç çok nadir olduğunda */
  estimateNoteExtremelyRare: string
}

export type TranslationMap = Record<Language, string>
