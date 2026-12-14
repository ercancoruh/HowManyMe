import type { UserAnswers } from "@/features/estimator/estimate"

/** Ages under 15. Marriage, smoking, and alcohol are not asked for these bands. */
export const CHILD_AGE_IDS = new Set(["age_0_4", "age_5_9", "age_10_14"])

const HIDDEN_FOR_CHILD = new Set([
  "marital_status",
  "smoker_status",
  "alcohol_status",
])

export function isAttributeApplicable(
  attributeId: string,
  answers: UserAnswers
): boolean {
  if (!HIDDEN_FOR_CHILD.has(attributeId)) return true
  const age = answers.age_band
  return typeof age !== "string" || !CHILD_AGE_IDS.has(age)
}

export function withAnswer(
  attributeIds: string[],
  answers: UserAnswers,
  attributeId: string,
  valueId: string
): UserAnswers {
  const next: UserAnswers = { ...answers, [attributeId]: valueId }
  return withoutHiddenAnswers(attributeIds, next)
}

export function withoutHiddenAnswers(
  attributeIds: string[],
  answers: UserAnswers
): UserAnswers {
  const next: UserAnswers = { ...answers }
  for (const id of attributeIds) {
    if (!isAttributeApplicable(id, next)) delete next[id]
  }
  return next
}

/** First applicable index strictly after `fromIndex`, or null when the wizard is finished. */
export function nextStepIndex(
  attributeIds: string[],
  answers: UserAnswers,
  fromIndex: number
): number | null {
  for (let index = fromIndex + 1; index < attributeIds.length; index += 1) {
    const id = attributeIds[index]
    if (id && isAttributeApplicable(id, answers)) return index
  }
  return null
}

export function applicableIndexes(
  attributeIds: string[],
  answers: UserAnswers
): number[] {
  const indexes: number[] = []
  for (let index = 0; index < attributeIds.length; index += 1) {
    const id = attributeIds[index]
    if (id && isAttributeApplicable(id, answers)) indexes.push(index)
  }
  return indexes
}

export function lastAnsweredIndex(
  attributeIds: string[],
  answers: UserAnswers
): number {
  let last = 0
  attributeIds.forEach((id, index) => {
    if (answers[id]) last = index
  })
  return last
}
