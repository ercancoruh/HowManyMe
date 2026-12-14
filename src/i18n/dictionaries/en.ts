import type { Dictionary } from "@/i18n/types"

export const enDictionary: Dictionary = {
  appTitle: "HowManyMe",
  documentTitle: "HowManyMe — How many people in a country share your traits?",
  metaDescription:
    "Estimate how many people in a selected country share the traits you pick. The count uses that country's population.",
  appSubtitle:
    "Pick a country, then estimate how many people there share the traits you select.",
  languageLabel: "Language",
  themeLabel: "Theme",
  themeLight: "Light",
  themeDark: "Dark",
  stepLabel: "Step",
  ofLabel: "of",
  nextButton: "Next",
  backButton: "Back",
  skipButton: "Skip",
  finishButton: "See result",
  restartButton: "Start over",
  restartConfirmTitle: "Start over?",
  restartConfirmBody: "This clears the answers in this tab.",
  restartConfirmAction: "Start over",
  restartCancel: "Cancel",
  shareButton: "Share result",
  shareCopied: "Copied",
  shareNote:
    "The link opens this result. It stays in the address bar and is not sent as a page request.",
  shareDialogTitle: "Share result",
  shareDialogBody: "The card shows this result. The link opens the same count.",
  shareDownload: "Download",
  shareCopyLink: "Copy link",
  selectPrompt: "Choose one option",
  noSearchResult: "No results found.",
  resultTitle: "Our estimate",
  resultDescription: "This is only an estimate.",
  estimatedPeople: "Estimated people",
  oneInLabel: "About 1 in {n}",
  estimateScope: "In {country} · population year {year}",
  confidenceLabel: "Confidence",
  confidenceLow: "Low",
  confidenceMedium: "Medium",
  confidenceHigh: "High",
  rangeLabel: "Sensitivity band",
  rangeHint:
    "Each selected probability is widened by about 15% on either side, then compounded. This is not a confidence interval.",
  assumptionsTitle: "How this is calculated",
  assumptionsBody:
    "Selected probabilities are multiplied, then raised to {alpha}. An exponent below 1 makes a probability below 1 larger. That offsets traits that tend to occur together, and it also applies when only one answer is selected. The baseline is the population of {country} (population year {year}). When age is selected, education and height use that age. Smoking, marriage, and alcohol are not asked under 15; from 15 they use that age. Marital status also uses sex when this country has a schedule.",
  countryStepTitle: "First question: Country",
  countryStepBody:
    "The estimate uses this country's population. Later questions use that country's probabilities.",
  continueButton: "Continue",
  loadingCountry: "Loading this country's data…",
  datasetLoadError: "This country's data could not be loaded.",
  syntheticTraitNote:
    "This is a share of phones, not of people, so it does not change the count.",
  syntheticExcludedNote: "Not part of the count:",
  sourceLabel: "Source",
  yearLabel: "Data year",
  choicesSoFarTitle: "Your answers so far",
  skippedStepLabel: "Skipped",
  progressPersistHint:
    "Choices stay in this tab until you refresh, leave, or start over. A result link restores only the answers in that link.",
  noAnswersYet: "No answers yet — your selections will appear here.",
  liveEstimateTitle: "Live estimate",
  estimateNoteBaseline:
    "No traits selected. Showing the population of {country}.",
  estimateNoteExtremelyRare:
    "The expected count is below one person. That is an average under this model, not a claim that nobody matches.",
}
