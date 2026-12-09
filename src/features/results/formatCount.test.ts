import { describe, expect, it } from "vitest"

import { formatWholeNumber, oneInCount } from "@/features/results/formatCount"

describe("formatWholeNumber", () => {
  it("keeps values under 1 below one, including those that round to 1", () => {
    expect(formatWholeNumber(0.4, "en")).toBe("< 1")
    expect(formatWholeNumber(0.6, "en")).toBe("< 1")
    expect(formatWholeNumber(0.6, "tr")).toBe("1'den az")
  })

  it("groups thousands for each language", () => {
    expect(formatWholeNumber(1_234_567, "en")).toBe("1,234,567")
    expect(formatWholeNumber(1_234_567, "tr").replace(/\s/g, "")).toBe(
      "1.234.567"
    )
  })
})

describe("oneInCount", () => {
  it("rounds the population divided by the estimate", () => {
    expect(oneInCount(85_325_965, 9_213_250)).toBe(9)
    expect(oneInCount(100, 100)).toBe(1)
    expect(oneInCount(100, 0)).toBeNull()
  })
})
