import { describe, expect, it } from "vitest"

import { ESTIMATE_NOTE_EXTREMELY_RARE } from "@/features/estimator/estimate-notes"
import { estimateHowManyLikeMe } from "@/features/estimator/estimate"
import type { PopulationDataset } from "@/data/schema"

const dataset: PopulationDataset = {
  countryCode: "tr",
  version: "test-version",
  worldPopulation: 1_000_000_000,
  asOfYear: 2026,
  alpha: 0.9,
  minProbabilityFloor: 1e-12,
  attributes: [
    {
      id: "a",
      label: { en: "A", tr: "A" },
      values: [
        { id: "x", label: { en: "X", tr: "X" }, p: 0.5 },
        { id: "y", label: { en: "Y", tr: "Y" }, p: 0.5 },
      ],
    },
    {
      id: "b",
      label: { en: "B", tr: "B" },
      values: [{ id: "x", label: { en: "X", tr: "X" }, p: 0.2 }],
    },
  ],
}

describe("estimateHowManyLikeMe", () => {
  it("returns baseline when no answers are selected", () => {
    const result = estimateHowManyLikeMe(dataset, {})
    expect(result.expectedCount).toBe(dataset.worldPopulation)
    expect(result.selectedAttributes).toBe(0)
    expect(result.confidence).toBe("low")
  })

  it("computes lower number for more specific answers", () => {
    const aOnly = estimateHowManyLikeMe(dataset, { a: "x" })
    const aAndB = estimateHowManyLikeMe(dataset, { a: "x", b: "x" })
    expect(aAndB.expectedCount).toBeLessThan(aOnly.expectedCount)
  })

  it("ignores unknown values safely", () => {
    const result = estimateHowManyLikeMe(dataset, { a: "does_not_exist" })
    expect(result.notes.length).toBeGreaterThan(0)
    expect(result.selectedAttributes).toBe(0)
  })

  it("raises a single probability when alpha is below 1", () => {
    const result = estimateHowManyLikeMe(dataset, { a: "x" })
    const independent = dataset.worldPopulation * 0.5
    expect(result.expectedCount).toBeCloseTo(
      dataset.worldPopulation * 0.5 ** dataset.alpha
    )
    expect(result.expectedCount).toBeGreaterThan(independent)
    expect(result.lowCount).toBeLessThanOrEqual(result.expectedCount)
    expect(result.highCount).toBeGreaterThanOrEqual(result.expectedCount)
  })

  it("keeps a sub-one count inside its band and does not invent a 0.1 floor", () => {
    const tiny: PopulationDataset = {
      ...dataset,
      worldPopulation: 1_000,
      attributes: [
        {
          id: "a",
          label: { en: "A", tr: "A" },
          values: [{ id: "x", label: { en: "X", tr: "X" }, p: 1e-8 }],
        },
      ],
    }
    const result = estimateHowManyLikeMe(tiny, { a: "x" })
    expect(result.expectedCount).toBeLessThan(1)
    expect(result.lowCount).toBeLessThan(0.1)
    expect(result.highCount).toBeLessThan(1)
    expect(result.lowCount).toBeLessThanOrEqual(result.expectedCount)
    expect(result.highCount).toBeGreaterThanOrEqual(result.expectedCount)
    expect(result.confidence).toBe("low")
    expect(result.notes).toContain(ESTIMATE_NOTE_EXTREMELY_RARE)
  })

  it("leaves a global-prior trait out of the count", () => {
    const mixed: PopulationDataset = {
      ...dataset,
      attributes: [
        {
          id: "age_band",
          label: { en: "Age", tr: "Yaş" },
          values: [
            { id: "age_30_34", label: { en: "30–34", tr: "30–34" }, p: 0.5 },
          ],
        },
        {
          id: "mobile_os",
          label: { en: "Phone", tr: "Telefon" },
          values: [
            { id: "android", label: { en: "Android", tr: "Android" }, p: 0.1 },
          ],
        },
      ],
    }
    const ageOnly = estimateHowManyLikeMe(mixed, { age_band: "age_30_34" })
    const both = estimateHowManyLikeMe(mixed, {
      age_band: "age_30_34",
      mobile_os: "android",
    })
    expect(both.expectedCount).toBeCloseTo(ageOnly.expectedCount)
    expect(both.excludedAttributeIds).toEqual(["mobile_os"])
    expect(both.selectedAttributes).toBe(1)
    expect(both.totalAttributes).toBe(1)
  })

  it("keeps the country population when only synthetic traits are selected", () => {
    const eyes: PopulationDataset = {
      ...dataset,
      attributes: [
        {
          id: "mobile_os",
          label: { en: "Phone", tr: "Telefon" },
          values: [
            { id: "android", label: { en: "Android", tr: "Android" }, p: 0.1 },
          ],
        },
      ],
    }
    const result = estimateHowManyLikeMe(eyes, { mobile_os: "android" })
    expect(result.expectedCount).toBe(eyes.worldPopulation)
    expect(result.excludedAttributeIds).toEqual(["mobile_os"])
    expect(result.selectedAttributes).toBe(0)
  })
})
