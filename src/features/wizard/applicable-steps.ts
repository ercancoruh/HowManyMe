import { conditionalValueProbability } from "@/data/conditioning"
import type { DatasetAttribute, DatasetValue } from "@/data/schema"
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

function offerProbability(
  attribute: DatasetAttribute,
  valueId: string,
  answers: UserAnswers
): number | undefined {
  const conditioning = attribute.conditioning
  if (
    !conditioning ||
    (conditioning.kind !== "attainment_25" &&
      conditioning.kind !== "marital_schedule")
  ) {
    return undefined
  }
  return conditionalValueProbability(
    conditioning,
    valueId,
    { age_band: answers.age_band, sex: answers.sex },
    undefined
  )
}

/** Values that score above zero for the selected age and sex. */
export function offeredAttributeValues(
  attribute: DatasetAttribute,
  answers: UserAnswers
): DatasetValue[] {
  return attribute.values.filter((value) => {
    const probability = offerProbability(attribute, value.id, answers)
    return probability === undefined || probability > 0
  })
}

/**
 * A step is shown when an answer can change the count.
 * One option at probability 1 is omitted.
 */
export function isStepShown(
  attribute: DatasetAttribute,
  answers: UserAnswers
): boolean {
  if (!isAttributeApplicable(attribute.id, answers)) return false
  const offered = offeredAttributeValues(attribute, answers)
  if (offered.length !== 1) return offered.length > 0
  const only = offered[0]
  if (!only) return false
  const probability = offerProbability(attribute, only.id, answers)
  const scored = probability === undefined ? only.p : probability
  return scored < 1 - 1e-9
}

function stepShown(
  attributeId: string,
  answers: UserAnswers,
  attributes?: readonly DatasetAttribute[]
): boolean {
  const attribute = attributes?.find((item) => item.id === attributeId)
  if (!attribute) return isAttributeApplicable(attributeId, answers)
  return isStepShown(attribute, answers)
}

/** Drops hidden questions and answers that would score zero. */
export function withoutUnscoredAnswers(
  attributes: readonly DatasetAttribute[],
  answers: UserAnswers
): UserAnswers {
  const next = withoutHiddenAnswers(
    attributes.map((attribute) => attribute.id),
    answers
  )
  for (const attribute of attributes) {
    const selected = next[attribute.id]
    if (!isStepShown(attribute, next)) {
      delete next[attribute.id]
      continue
    }
    if (
      typeof selected === "string" &&
      !offeredAttributeValues(attribute, next).some(
        (value) => value.id === selected
      )
    ) {
      delete next[attribute.id]
    }
  }
  return next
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
  fromIndex: number,
  attributes?: readonly DatasetAttribute[]
): number | null {
  for (let index = fromIndex + 1; index < attributeIds.length; index += 1) {
    const id = attributeIds[index]
    if (id && stepShown(id, answers, attributes)) return index
  }
  return null
}

export function applicableIndexes(
  attributeIds: string[],
  answers: UserAnswers,
  attributes?: readonly DatasetAttribute[]
): number[] {
  const indexes: number[] = []
  for (let index = 0; index < attributeIds.length; index += 1) {
    const id = attributeIds[index]
    if (id && stepShown(id, answers, attributes)) indexes.push(index)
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
