import { describe, expect, it } from "vitest"

import {
  isAttributeApplicable,
  nextStepIndex,
  withAnswer,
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
})
