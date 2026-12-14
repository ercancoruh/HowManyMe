import type { PopulationDataset } from "@/data/schema"
import type { UserAnswers } from "@/features/estimator/estimate"
import {
  isStepShown,
  lastAnsweredIndex,
  nextStepIndex,
  withoutUnscoredAnswers,
} from "@/features/wizard/applicable-steps"

/** Removed on load so another page on this origin cannot read an old wizard blob. */
export const WIZARD_STORAGE_KEY = "howmanyme.wizard.v1"

export type WizardHistoryState = {
  stepIndex: number
  isComplete: boolean
  /** Non-sensitive answers stored in the browser history entry. */
  answers: UserAnswers
  countryCode?: string
  /** Key for the full in-tab answers. Lost on refresh. */
  sessionToken?: string
}

const sessionAnswers = new Map<string, UserAnswers>()
let sessionSerial = 0

/** Keeps the full answers in this page only, and returns a history entry without sensitive ones. */
export function sealHistoryAnswers(
  dataset: PopulationDataset,
  answers: UserAnswers
): { sessionToken: string; answers: UserAnswers } {
  const sessionToken = `s${sessionSerial}`
  sessionSerial += 1
  sessionAnswers.set(sessionToken, answers)
  return { sessionToken, answers: answersForShare(dataset, answers) }
}

/** Restores this page's answers, or the history entry with sensitive traits removed. */
export function unsealHistoryAnswers(
  dataset: PopulationDataset,
  state: { sessionToken?: string; answers?: UserAnswers }
): UserAnswers {
  if (state.sessionToken) {
    const recalled = sessionAnswers.get(state.sessionToken)
    if (recalled) return knownValueAnswers(dataset, recalled)
  }
  return knownValueAnswers(
    dataset,
    answersForShare(dataset, state.answers ?? {})
  )
}

export function datasetStamp(dataset: PopulationDataset): string {
  return `${dataset.countryCode}-${dataset.version}-${dataset.asOfYear}-${dataset.attributes.map((attribute) => attribute.id).join("|")}`
}

export function forgetWizardStorage(): void {
  if (typeof sessionStorage === "undefined") return
  try {
    sessionStorage.removeItem(WIZARD_STORAGE_KEY)
  } catch {
    /* private mode */
  }
}

/** Browser history omits sensitive traits. A copied result link does not. */
export function answersForShare(
  dataset: PopulationDataset,
  answers: UserAnswers
): UserAnswers {
  const shared: UserAnswers = {}
  for (const attribute of dataset.attributes) {
    if (attribute.sensitive) continue
    const valueId = answers[attribute.id]
    if (typeof valueId === "string" && valueId.length > 0) {
      shared[attribute.id] = valueId
    }
  }
  return shared
}

/** True when a result hash still carries an answer the page will not load. */
export function shareHashMismatches(
  hash: string,
  answers: UserAnswers
): boolean {
  if (!hash.startsWith("#hm=")) return false
  return hash.slice(4) !== encodeShareAnswers(answers)
}

export function encodeShareAnswers(answers: UserAnswers): string {
  return Object.entries(answers)
    .filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && entry[1].length > 0
    )
    .map(
      ([id, value]) => `${encodeURIComponent(id)}.${encodeURIComponent(value)}`
    )
    .join(",")
}

export function decodeShareAnswers(hash: string): UserAnswers {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash
  if (!raw.startsWith("hm=")) return {}
  const answers: UserAnswers = {}
  const body = raw.slice(3)
  if (body.length === 0) return answers
  for (const part of body.split(",")) {
    const dot = part.indexOf(".")
    if (dot <= 0) continue
    try {
      const id = decodeURIComponent(part.slice(0, dot))
      const value = decodeURIComponent(part.slice(dot + 1))
      if (id.length > 0 && value.length > 0) answers[id] = value
    } catch {
      /* skip a broken pair */
    }
  }
  return answers
}

function knownValueAnswers(
  dataset: PopulationDataset,
  answers: UserAnswers
): UserAnswers {
  const known: UserAnswers = {}
  for (const attribute of dataset.attributes) {
    const valueId = answers[attribute.id]
    if (
      typeof valueId === "string" &&
      attribute.values.some((value) => value.id === valueId)
    ) {
      known[attribute.id] = valueId
    }
  }
  return known
}

/** Every scored answer, so opening the link shows the same count. */
export function answersForResultLink(
  dataset: PopulationDataset,
  answers: UserAnswers
): UserAnswers {
  return withoutUnscoredAnswers(
    dataset.attributes,
    knownValueAnswers(dataset, answers)
  )
}

function answersForDataset(
  dataset: PopulationDataset,
  answers: UserAnswers
): UserAnswers {
  return answersForResultLink(dataset, answers)
}

function readLocation(): {
  search: string
  hash: string
  pathname: string
} | null {
  if (typeof location === "undefined") return null
  return {
    search: location.search,
    hash: location.hash,
    pathname: location.pathname,
  }
}

export function readCountryFromLocation(): string | null {
  const current = readLocation()
  if (!current) return null
  const code = new URLSearchParams(current.search).get("country")
  return code && code.length > 0 ? code.toLowerCase() : null
}

export function readWizardUrl(): { stepIndex?: number; isComplete?: boolean } {
  const current = readLocation()
  if (!current) return {}
  const params = new URLSearchParams(current.search)
  if (params.get("view") === "result") return { isComplete: true }
  const step = params.get("step")
  if (step === null || step === "") return {}
  const parsed = Number.parseInt(step, 10)
  if (!Number.isInteger(parsed) || parsed < 0) return {}
  return { stepIndex: parsed, isComplete: false }
}

function clampStep(step: number, totalSteps: number): number {
  if (totalSteps <= 0) return 0
  return Math.min(Math.max(0, step), totalSteps - 1)
}

/** First load uses the address only. Session storage is cleared and never written. */
export function resolveWizardInitialState(
  dataset: PopulationDataset
): WizardHistoryState {
  forgetWizardStorage()
  const total = dataset.attributes.length
  const ids = dataset.attributes.map((attribute) => attribute.id)
  const current = readLocation()
  const shared = answersForDataset(
    dataset,
    decodeShareAnswers(current?.hash ?? "")
  )
  const url = readWizardUrl()
  const hasShare = (current?.hash ?? "").startsWith("#hm=")

  if (
    url.isComplete === true ||
    (hasShare && typeof url.stepIndex !== "number")
  ) {
    const stepIndex = hasShare ? lastAnsweredIndex(ids, shared) : 0
    return {
      stepIndex: clampStep(stepIndex, total),
      isComplete: true,
      answers: shared,
      countryCode: dataset.countryCode,
    }
  }

  if (typeof url.stepIndex === "number") {
    let stepIndex = clampStep(url.stepIndex, total)
    const current = dataset.attributes[stepIndex]
    if (current && !isStepShown(current, shared)) {
      const next = nextStepIndex(ids, shared, stepIndex - 1, dataset.attributes)
      if (next === null) {
        return {
          stepIndex: clampStep(stepIndex, total),
          isComplete: true,
          answers: shared,
          countryCode: dataset.countryCode,
        }
      }
      stepIndex = next
    }
    return {
      stepIndex,
      isComplete: false,
      answers: shared,
      countryCode: dataset.countryCode,
    }
  }

  return {
    stepIndex: 0,
    isComplete: false,
    answers: shared,
    countryCode: dataset.countryCode,
  }
}

function searchFor(state: WizardHistoryState, keepShareHash: boolean): string {
  const params = new URLSearchParams()
  if (state.countryCode) params.set("country", state.countryCode)
  if (state.isComplete) params.set("view", "result")
  else params.set("step", String(state.stepIndex))
  const current = readLocation()
  const hash =
    keepShareHash && current?.hash.startsWith("#hm=") ? current.hash : ""
  const query = params.toString()
  return `${query.length > 0 ? `?${query}` : ""}${hash}`
}

export function replaceWizardHistory(
  state: WizardHistoryState,
  keepShareHash = false
): void {
  if (typeof window === "undefined") return
  window.history.replaceState(
    state,
    "",
    `${window.location.pathname}${searchFor(state, keepShareHash)}`
  )
}

export function pushWizardHistory(state: WizardHistoryState): void {
  if (typeof window === "undefined") return
  window.history.pushState(
    state,
    "",
    `${window.location.pathname}${searchFor(state, false)}`
  )
}

export function clearWizardHistory(): void {
  if (typeof window === "undefined") return
  forgetWizardStorage()
  window.history.replaceState(null, "", window.location.pathname)
}

export function publishShareUrl(
  dataset: PopulationDataset,
  answers: UserAnswers
): string {
  const url = new URL(window.location.href)
  url.search = ""
  url.searchParams.set("country", dataset.countryCode)
  url.searchParams.set("view", "result")
  url.hash = `hm=${encodeShareAnswers(answersForResultLink(dataset, answers))}`
  const state = window.history.state as WizardHistoryState | null
  const sealed = sealHistoryAnswers(dataset, answers)
  window.history.replaceState(
    state
      ? {
          ...state,
          answers: answersForShare(dataset, state.answers ?? {}),
          sessionToken: state.sessionToken ?? sealed.sessionToken,
        }
      : {
          stepIndex: 0,
          isComplete: true,
          answers: sealed.answers,
          countryCode: dataset.countryCode,
          sessionToken: sealed.sessionToken,
        },
    "",
    url
  )
  return url.toString()
}
