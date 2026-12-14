import { describe, expect, it } from "vitest"

import type { DatasetAttribute } from "@/data/schema"
import {
  isAttributeApplicable,
  isStepShown,
  nextStepIndex,
  offeredAttributeValues,
  withAnswer,
  withoutUnscoredAnswers,
} from "@/features/wizard/applicable-steps"

const ids = [
  "age_band",
  "sex",
  "marital_status",
  "smoker_status",
  "alcohol_status",
  "religion",
]

describe("applicable steps", () => {
  it("hides marriage, smoking, and alcohol for ages under 15", () => {
    const child = { age_band: "age_0_4" }
    expect(isAttributeApplicable("marital_status", child)).toBe(false)
    expect(isAttributeApplicable("smoker_status", child)).toBe(false)
    expect(isAttributeApplicable("alcohol_status", child)).toBe(false)
    expect(isAttributeApplicable("religion", child)).toBe(true)
    expect(
      isAttributeApplicable("marital_status", { age_band: "age_30_34" })
    ).toBe(true)
    expect(
      isAttributeApplicable("smoker_status", { age_band: "age_15_19" })
    ).toBe(true)
    expect(isAttributeApplicable("smoker_status", {})).toBe(true)
    expect(isAttributeApplicable("alcohol_status", {})).toBe(true)
  })

  it("skips those questions and drops their answers when age becomes a child band", () => {
    const answers = withAnswer(
      ids,
      {
        marital_status: "married",
        smoker_status: "current_smoker",
        alcohol_status: "never",
      },
      "age_band",
      "age_5_9"
    )
    expect(answers.marital_status).toBeUndefined()
    expect(answers.smoker_status).toBeUndefined()
    expect(answers.alcohol_status).toBeUndefined()
    expect(nextStepIndex(ids, answers, 0)).toBe(1)
    expect(nextStepIndex(ids, answers, 1)).toBe(5)
  })

  it("hides education levels an age cannot finish and skips a certain question", () => {
    const education: DatasetAttribute = {
      id: "education_level",
      label: { en: "Education", tr: "Eğitim" },
      conditioning: {
        kind: "attainment_25",
        adult: { no_formal: 0.2, primary: 0.3, bachelor: 0.5 },
      },
      values: [
        { id: "no_formal", label: { en: "None", tr: "Yok" }, p: 0.2 },
        { id: "primary", label: { en: "Primary", tr: "İlk" }, p: 0.3 },
        { id: "bachelor", label: { en: "Bachelor", tr: "Lisans" }, p: 0.5 },
      ],
    }
    const religion: DatasetAttribute = {
      id: "religion",
      label: { en: "Religion", tr: "Din" },
      values: [{ id: "islam", label: { en: "Islam", tr: "İslam" }, p: 0.4 }],
    }
    expect(
      offeredAttributeValues(education, { age_band: "age_0_4" }).map(
        (value) => value.id
      )
    ).toEqual(["no_formal"])
    expect(isStepShown(education, { age_band: "age_0_4" })).toBe(false)
    expect(
      offeredAttributeValues(education, { age_band: "age_10_14" }).map(
        (value) => value.id
      )
    ).toEqual(["no_formal", "primary"])
    expect(isStepShown(education, { age_band: "age_10_14" })).toBe(true)
    expect(
      withoutUnscoredAnswers(
        [
          {
            id: "age_band",
            label: { en: "Age", tr: "Yaş" },
            values: [
              { id: "age_0_4", label: { en: "0–4", tr: "0–4" }, p: 0.1 },
            ],
          },
          education,
        ],
        { age_band: "age_0_4", education_level: "bachelor" }
      ).education_level
    ).toBeUndefined()
    expect(
      nextStepIndex(
        ["age_band", "education_level", "religion"],
        { age_band: "age_0_4" },
        0,
        [
          {
            id: "age_band",
            label: { en: "Age", tr: "Yaş" },
            values: [
              { id: "age_0_4", label: { en: "0–4", tr: "0–4" }, p: 0.1 },
            ],
          },
          education,
          religion,
        ]
      )
    ).toBe(2)
  })

  it("hides a marital status whose age probability is zero", () => {
    const marital: DatasetAttribute = {
      id: "marital_status",
      label: { en: "Marital", tr: "Medeni" },
      conditioning: {
        kind: "marital_schedule",
        byAge: {
          age_15_19: {
            never_married: 0.9,
            married: 0.1,
            separated_divorced: 0,
            widowed: 0,
          },
        },
        female: {
          age_15_19: {
            never_married: 0.9,
            married: 0.1,
            separated_divorced: 0,
            widowed: 0,
          },
        },
        male: {
          age_15_19: {
            never_married: 0.9,
            married: 0.1,
            separated_divorced: 0,
            widowed: 0,
          },
        },
      },
      values: [
        { id: "never_married", label: { en: "Never", tr: "Hiç" }, p: 0.4 },
        { id: "married", label: { en: "Married", tr: "Evli" }, p: 0.4 },
        {
          id: "separated_divorced",
          label: { en: "Separated", tr: "Ayrı" },
          p: 0.1,
        },
        { id: "widowed", label: { en: "Widowed", tr: "Dul" }, p: 0.1 },
      ],
    }
    expect(
      offeredAttributeValues(marital, {
        age_band: "age_15_19",
        sex: "female",
      }).map((value) => value.id)
    ).toEqual(["never_married", "married"])
    expect(
      withoutUnscoredAnswers([marital], {
        age_band: "age_15_19",
        marital_status: "widowed",
      }).marital_status
    ).toBeUndefined()
  })
})
