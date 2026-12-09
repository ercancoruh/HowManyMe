import { conditionalValueProbability, type AgeShare } from "@/data/conditioning"
import type {
  DatasetAttribute,
  DatasetValue,
  PopulationDataset,
} from "@/data/schema"
import { isSyntheticAttribute } from "@/data/synthetic-attributes"
import {
  ESTIMATE_NOTE_BASELINE,
  ESTIMATE_NOTE_EXTREMELY_RARE,
} from "@/features/estimator/estimate-notes"

export type UserAnswers = Record<string, string | undefined>

export type EstimateConfidence = "low" | "medium" | "high"

export type EstimateResult = {
  expectedCount: number
  lowCount: number
  highCount: number
  probability: number
  selectedAttributes: number
  totalAttributes: number
  confidence: EstimateConfidence
  notes: string[]
  /** Answered traits that use one global estimate in every country. */
  excludedAttributeIds: string[]
}

function scoredProbability(
  attribute: DatasetAttribute,
  value: DatasetValue,
  answers: UserAnswers,
  ageShares: AgeShare[],
  bound: "point" | "low" | "high"
): number {
  const conditional = attribute.conditioning
    ? conditionalValueProbability(
        attribute.conditioning,
        value.id,
        { age_band: answers.age_band, sex: answers.sex },
        ageShares
      )
    : undefined
  const point = conditional ?? value.p
  if (bound === "point") return point
  if (conditional !== undefined) {
    return bound === "low"
      ? Math.max(point * 0.85, 0)
      : Math.min(point * 1.15, 1)
  }
  if (bound === "low") return value.ci95?.[0] ?? Math.max(point * 0.85, 0)
  return value.ci95?.[1] ?? Math.min(point * 1.15, 1)
}

export function estimateHowManyLikeMe(
  dataset: PopulationDataset,
  answers: UserAnswers
): EstimateResult {
  const notes: string[] = []
  const matched = dataset.attributes
    .map((attribute) => {
      const selectedValueId = answers[attribute.id]
      if (!selectedValueId) {
        return null
      }

      const value = attribute.values.find((item) => item.id === selectedValueId)
      if (!value) {
        notes.push(`Missing frequency for ${attribute.id}=${selectedValueId}`)
        return null
      }

      return { attribute, value }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)

  const counted = matched.filter(
    (item) => !isSyntheticAttribute(item.attribute.id)
  )
  const excludedAttributeIds = matched
    .filter((item) => isSyntheticAttribute(item.attribute.id))
    .map((item) => item.attribute.id)
  const scoringTotal = dataset.attributes.filter(
    (attribute) => !isSyntheticAttribute(attribute.id)
  ).length

  if (counted.length === 0) {
    return {
      expectedCount: dataset.worldPopulation,
      lowCount: dataset.worldPopulation,
      highCount: dataset.worldPopulation,
      probability: 1,
      selectedAttributes: 0,
      totalAttributes: scoringTotal,
      confidence: "low",
      notes: [ESTIMATE_NOTE_BASELINE],
      excludedAttributeIds,
    }
  }

  const ageShares =
    dataset.attributes
      .find((attribute) => attribute.id === "age_band")
      ?.values.map((value) => ({ id: value.id, p: value.p })) ?? []

  const probabilityRaw = counted.reduce((acc, item) => {
    const weight = item.attribute.weight ?? 1
    const baseProbability = Math.max(
      scoredProbability(
        item.attribute,
        item.value,
        answers,
        ageShares,
        "point"
      ),
      dataset.minProbabilityFloor
    )
    return acc * Math.pow(baseProbability, weight)
  }, 1)

  const lowRaw = counted.reduce((acc, item) => {
    const weight = item.attribute.weight ?? 1
    const ciLow = scoredProbability(
      item.attribute,
      item.value,
      answers,
      ageShares,
      "low"
    )
    return acc * Math.pow(Math.max(ciLow, dataset.minProbabilityFloor), weight)
  }, 1)

  const highRaw = counted.reduce((acc, item) => {
    const weight = item.attribute.weight ?? 1
    const ciHigh = scoredProbability(
      item.attribute,
      item.value,
      answers,
      ageShares,
      "high"
    )
    return acc * Math.pow(Math.max(ciHigh, dataset.minProbabilityFloor), weight)
  }, 1)

  const probability = Math.max(
    Math.pow(probabilityRaw, dataset.alpha),
    dataset.minProbabilityFloor
  )
  const lowProbability = Math.max(
    Math.min(Math.pow(lowRaw, dataset.alpha), Math.pow(highRaw, dataset.alpha)),
    dataset.minProbabilityFloor
  )
  const highProbability = Math.max(
    Math.max(Math.pow(lowRaw, dataset.alpha), Math.pow(highRaw, dataset.alpha)),
    dataset.minProbabilityFloor
  )

  const expectedCount = dataset.worldPopulation * probability
  const lowCount = Math.min(
    dataset.worldPopulation * lowProbability,
    expectedCount
  )
  const highCount = Math.max(
    dataset.worldPopulation * highProbability,
    expectedCount
  )

  const coverage = scoringTotal === 0 ? 0 : counted.length / scoringTotal
  const uncertaintyRatio = highCount / Math.max(lowCount, 1e-9)
  let confidence: EstimateConfidence =
    coverage >= 0.7 && uncertaintyRatio <= 4
      ? "high"
      : coverage >= 0.4 && uncertaintyRatio <= 10
        ? "medium"
        : "low"

  if (expectedCount < 1) {
    notes.push(ESTIMATE_NOTE_EXTREMELY_RARE)
    confidence = "low"
  }

  return {
    expectedCount,
    lowCount,
    highCount,
    probability,
    selectedAttributes: counted.length,
    totalAttributes: scoringTotal,
    confidence,
    notes,
    excludedAttributeIds,
  }
}
