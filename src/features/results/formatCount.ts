import type { Language } from "@/i18n/types"

export function belowOneLabel(language: Language) {
  return language === "tr" ? "1'den az" : "< 1"
}

export function formatWholeNumber(value: number, language: Language) {
  if (value < 1) {
    return belowOneLabel(language)
  }

  const locale = language === "tr" ? "tr-TR" : "en-US"

  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
    useGrouping: true,
  }).format(Math.round(value))
}

/** People per one match, rounded. Null when the count cannot be turned into a ratio. */
export function oneInCount(
  population: number,
  expectedCount: number
): number | null {
  if (!Number.isFinite(population) || !Number.isFinite(expectedCount))
    return null
  if (population <= 0 || expectedCount <= 0) return null
  const ratio = population / expectedCount
  if (!Number.isFinite(ratio)) return null
  return Math.max(1, Math.round(ratio))
}
