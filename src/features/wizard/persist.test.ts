import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { PopulationDataset } from "@/data/schema"
import {
  WIZARD_STORAGE_KEY,
  answersForResultLink,
  answersForShare,
  decodeShareAnswers,
  encodeShareAnswers,
  forgetWizardStorage,
  resolveWizardInitialState,
  sealHistoryAnswers,
  shareHashMismatches,
  unsealHistoryAnswers,
} from "@/features/wizard/persist"

const dataset: PopulationDataset = {
  countryCode: "turkiye",
  version: "v1",
  worldPopulation: 100,
  asOfYear: 2023,
  alpha: 0.86,
  minProbabilityFloor: 1e-12,
  attributes: [
    {
      id: "age_band",
      label: { en: "Age", tr: "Yaş" },
      values: [
        { id: "age_30_34", label: { en: "30–34", tr: "30–34" }, p: 0.1 },
        { id: "age_0_4", label: { en: "0–4", tr: "0–4" }, p: 0.1 },
      ],
    },
    {
      id: "blood_type",
      label: { en: "Blood", tr: "Kan" },
      sensitive: true,
      values: [{ id: "ab_neg", label: { en: "AB-", tr: "AB-" }, p: 0.01 }],
    },
  ],
}

const memory = new Map<string, string>()
const originalLocation =
  "location" in globalThis ? globalThis.location : undefined
const originalSession =
  "sessionStorage" in globalThis ? globalThis.sessionStorage : undefined

beforeEach(() => {
  memory.clear()
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value)
      },
      removeItem: (key: string) => {
        memory.delete(key)
      },
    },
  })
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { search: "", hash: "", pathname: "/" },
  })
})

afterEach(() => {
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: originalLocation,
  })
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: originalSession,
  })
})

describe("share links", () => {
  it("round-trips answer ids", () => {
    const encoded = encodeShareAnswers({
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
    expect(decodeShareAnswers(`#hm=${encoded}`)).toEqual({
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
  })

  it("keeps every scored answer in a result link", () => {
    const shared = answersForResultLink(dataset, {
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
    expect(shared).toEqual({
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
    expect(encodeShareAnswers(shared)).toContain("blood_type")
  })

  it("leaves sensitive answers out of a history entry", () => {
    const shared = answersForShare(dataset, {
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
    expect(shared).toEqual({ age_band: "age_30_34" })
  })

  it("restores a valid sensitive answer when a link is opened", () => {
    const encoded = encodeShareAnswers({
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: {
        search: "?country=turkiye&view=result",
        hash: `#hm=${encoded}`,
        pathname: "/",
      },
    })
    expect(resolveWizardInitialState(dataset).answers).toEqual({
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
    expect(
      shareHashMismatches(`#hm=${encoded}`, {
        age_band: "age_30_34",
        blood_type: "ab_neg",
      })
    ).toBe(false)
  })

  it("keeps sensitive answers in this page and strips them from history entries", () => {
    const sealed = sealHistoryAnswers(dataset, {
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
    expect(sealed.answers).toEqual({ age_band: "age_30_34" })
    expect(unsealHistoryAnswers(dataset, sealed)).toEqual({
      age_band: "age_30_34",
      blood_type: "ab_neg",
    })
    expect(
      unsealHistoryAnswers(dataset, {
        answers: { age_band: "age_30_34", blood_type: "ab_neg" },
      })
    ).toEqual({ age_band: "age_30_34" })
    expect(
      unsealHistoryAnswers(dataset, { answers: { age_band: "nope" } })
    ).toEqual({})
  })

  it("restores a shared result and drops unknown ids", () => {
    const encoded = encodeShareAnswers({
      age_band: "age_30_34",
      blood_type: "nope",
      missing: "x",
    })
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: {
        search: "?country=turkiye&view=result",
        hash: `#hm=${encoded}`,
        pathname: "/",
      },
    })
    const restored = resolveWizardInitialState(dataset)
    expect(restored.isComplete).toBe(true)
    expect(restored.answers).toEqual({ age_band: "age_30_34" })
    expect(restored.stepIndex).toBe(0)
  })

  it("moves a child past marriage and smoking", () => {
    const childDataset: PopulationDataset = {
      ...dataset,
      attributes: [
        dataset.attributes[0],
        {
          id: "marital_status",
          label: { en: "Marital", tr: "Medeni" },
          values: [
            { id: "never_married", label: { en: "Never", tr: "Hiç" }, p: 1 },
          ],
        },
        {
          id: "smoker_status",
          label: { en: "Smoking", tr: "Sigara" },
          values: [
            { id: "never_smoked", label: { en: "Never", tr: "Hiç" }, p: 1 },
          ],
        },
      ],
    }
    const encoded = encodeShareAnswers({ age_band: "age_0_4" })
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: {
        search: "?country=turkiye&step=1",
        hash: `#hm=${encoded}`,
        pathname: "/",
      },
    })
    const restored = resolveWizardInitialState(childDataset)
    expect(restored.isComplete).toBe(true)
    expect(restored.answers).toEqual({ age_band: "age_0_4" })
    expect(restored.answers.marital_status).toBeUndefined()
    expect(restored.answers.smoker_status).toBeUndefined()
  })
})

describe("wizard storage", () => {
  it("deletes a leftover session blob and does not write a new one", () => {
    memory.set(
      WIZARD_STORAGE_KEY,
      JSON.stringify({ blood_type: "ab_neg", religion: "islam" })
    )
    resolveWizardInitialState(dataset)
    expect(memory.has(WIZARD_STORAGE_KEY)).toBe(false)
    forgetWizardStorage()
    expect(memory.has(WIZARD_STORAGE_KEY)).toBe(false)
  })
})
