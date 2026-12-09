import { describe, expect, it } from "vitest"

import { countryCatalog } from "@/data"
import { turkishCountryName } from "@/data/country-names-tr"

describe("Turkish country names", () => {
  it("names every catalog country, including Germany", () => {
    expect(turkishCountryName("germany")).toBe("Almanya")
    expect(turkishCountryName("turkiye")).toBe("Türkiye")
    for (const country of countryCatalog) {
      expect(turkishCountryName(country.code), country.code).toBeTruthy()
      expect(country.label.tr).toBe(turkishCountryName(country.code))
    }
  })
})
