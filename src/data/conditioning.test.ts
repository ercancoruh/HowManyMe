import { describe, expect, it } from "vitest"

import {
  conditionalValueProbability,
  populationMarginal,
  type AttributeConditioning,
} from "@/data/conditioning"
import { estimateHowManyLikeMe } from "@/features/estimator/estimate"
import type { PopulationDataset } from "@/data/schema"

const smoking: AttributeConditioning = {
  kind: "adult_only",
  childValueId: "never_smoked",
  adult: { current_smoker: 0.3, former_smoker: 0.1, never_smoked: 0.6 },
}

const education: AttributeConditioning = {
  kind: "attainment_25",
  adult: {
    no_formal: 0.1,
    primary: 0.2,
    lower_secondary: 0.2,
    upper_secondary: 0.2,
    associate: 0.1,
    bachelor: 0.1,
    postgraduate: 0.1,
  },
}

describe("age conditioning", () => {
  it("keeps adult smoking off childhood and uses the adult rate from age 15", () => {
    expect(
      conditionalValueProbability(
        smoking,
        "current_smoker",
        { age_band: "age_0_4" },
        undefined
      )
    ).toBe(0)
    expect(
      conditionalValueProbability(
        smoking,
        "never_smoked",
        { age_band: "age_10_14" },
        undefined
      )
    ).toBe(1)
    expect(
      conditionalValueProbability(
        smoking,
        "current_smoker",
        { age_band: "age_30_34" },
        undefined
      )
    ).toBeCloseTo(0.3)
  })

  it("caps completed education by age", () => {
    expect(
      conditionalValueProbability(
        education,
        "postgraduate",
        { age_band: "age_0_4" },
        undefined
      )
    ).toBe(0)
    expect(
      conditionalValueProbability(
        education,
        "postgraduate",
        { age_band: "age_20_24" },
        undefined
      )
    ).toBe(0)
    expect(
      conditionalValueProbability(
        education,
        "primary",
        { age_band: "age_10_14" },
        undefined
      )
    ).toBeCloseTo(0.2 / 0.3)
    expect(
      conditionalValueProbability(
        education,
        "bachelor",
        { age_band: "age_30_34" },
        undefined
      )
    ).toBeCloseTo(0.1)
  })

  it("treats children as never married and shifts adult height by sex", () => {
    const marital: AttributeConditioning = { kind: "marital_schedule" }
    const height: AttributeConditioning = { kind: "height_curve" }
    expect(
      conditionalValueProbability(
        marital,
        "married",
        { age_band: "age_5_9" },
        undefined
      )
    ).toBe(0)
    expect(
      conditionalValueProbability(
        marital,
        "never_married",
        { age_band: "age_5_9" },
        undefined
      )
    ).toBe(1)
    expect(
      conditionalValueProbability(
        marital,
        "married",
        { age_band: "age_30_34" },
        undefined
      )
    ).toBeCloseTo(0.68)

    const countrySchedule: AttributeConditioning = {
      kind: "marital_schedule",
      byAge: {
        age_30_34: {
          never_married: 0.2,
          married: 0.8,
          separated_divorced: 0,
          widowed: 0,
        },
      },
      female: {
        age_30_34: {
          never_married: 0.12,
          married: 0.88,
          separated_divorced: 0,
          widowed: 0,
        },
      },
      male: {
        age_30_34: {
          never_married: 0.28,
          married: 0.72,
          separated_divorced: 0,
          widowed: 0,
        },
      },
    }
    expect(
      conditionalValueProbability(
        countrySchedule,
        "married",
        { age_band: "age_5_9", sex: "female" },
        undefined
      )
    ).toBe(0)
    expect(
      conditionalValueProbability(
        countrySchedule,
        "married",
        { age_band: "age_30_34", sex: "female" },
        undefined
      )
    ).toBeCloseTo(0.88)
    expect(
      conditionalValueProbability(
        countrySchedule,
        "married",
        { age_band: "age_30_34", sex: "male" },
        undefined
      )
    ).toBeCloseTo(0.72)
    expect(
      conditionalValueProbability(
        countrySchedule,
        "married",
        { age_band: "age_30_34" },
        undefined
      )
    ).toBeCloseTo(0.8)
    expect(
      conditionalValueProbability(
        countrySchedule,
        "married",
        { age_band: "age_40_44", sex: "female" },
        undefined
      )
    ).toBeUndefined()

    const under120 = conditionalValueProbability(
      height,
      "under_120",
      { age_band: "age_0_4" },
      undefined
    )
    expect(under120).toBeGreaterThan(0.9)
    const male = conditionalValueProbability(
      height,
      "height_175_179",
      { age_band: "age_30_34", sex: "male" },
      undefined
    )
    const female = conditionalValueProbability(
      height,
      "height_175_179",
      { age_band: "age_30_34", sex: "female" },
      undefined
    )
    expect(male).toBeGreaterThan(female ?? 0)
  })

  it("mixes the adult smoking rate by the age structure", () => {
    const shares = [
      { id: "age_0_4", p: 0.25 },
      { id: "age_30_34", p: 0.75 },
    ]
    const marginal = populationMarginal(
      smoking,
      ["current_smoker", "former_smoker", "never_smoked"],
      shares
    )
    expect(marginal.current_smoker).toBeCloseTo(0.75 * 0.3)
    expect(marginal.never_smoked).toBeCloseTo(0.25 + 0.75 * 0.6)
  })
})

describe("estimateHowManyLikeMe age conditioning", () => {
  const dataset: PopulationDataset = {
    countryCode: "tr",
    version: "v",
    worldPopulation: 1_000_000,
    asOfYear: 2023,
    alpha: 1,
    minProbabilityFloor: 1e-12,
    attributes: [
      {
        id: "age_band",
        label: { en: "Age", tr: "Yaş" },
        values: [
          { id: "age_0_4", label: { en: "0–4", tr: "0–4" }, p: 0.25 },
          { id: "age_30_34", label: { en: "30–34", tr: "30–34" }, p: 0.75 },
        ],
      },
      {
        id: "smoker_status",
        label: { en: "Smoking", tr: "Sigara" },
        conditioning: smoking,
        values: [
          {
            id: "current_smoker",
            label: { en: "Current", tr: "Aktif" },
            p: 0.225,
          },
          {
            id: "former_smoker",
            label: { en: "Former", tr: "Eski" },
            p: 0.075,
          },
          { id: "never_smoked", label: { en: "Never", tr: "Hiç" }, p: 0.7 },
        ],
      },
    ],
  }

  it("multiplies age by the conditional smoking probability", () => {
    const child = estimateHowManyLikeMe(dataset, {
      age_band: "age_0_4",
      smoker_status: "current_smoker",
    })
    const adult = estimateHowManyLikeMe(dataset, {
      age_band: "age_30_34",
      smoker_status: "current_smoker",
    })
    const marginal = estimateHowManyLikeMe(dataset, {
      smoker_status: "current_smoker",
    })
    expect(child.expectedCount).toBeLessThan(1)
    expect(adult.expectedCount).toBeCloseTo(1_000_000 * 0.75 * 0.3)
    expect(marginal.expectedCount).toBeCloseTo(1_000_000 * 0.225)
  })
})
