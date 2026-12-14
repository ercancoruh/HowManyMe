import { describe, expect, it } from "vitest"

import {
  countryCatalog,
  defaultCountryCode,
  loadDatasetForCountry,
} from "@/data"
import measuredTraits from "@/data/sources/measured_traits.json"
import {
  conditionalValueProbability,
  populationMarginal,
} from "@/data/conditioning"
import { estimateHowManyLikeMe } from "@/features/estimator/estimate"

describe("country datasets", () => {
  it("loads country catalog", () => {
    expect(countryCatalog.length).toBeGreaterThan(0)
  })

  it("keeps Vatican City on the global age and sex prior", async () => {
    const vatican = await loadDatasetForCountry("vatican_city")
    expect(vatican.worldPopulation).toBe(762)
    const age = vatican.attributes.find(
      (attribute) => attribute.id === "age_band"
    )
    const sex = vatican.attributes.find((attribute) => attribute.id === "sex")
    expect(age?.source ?? "").toContain("World row")
    expect(age?.source ?? "").not.toContain("country series")
    expect(age?.source ?? "").not.toContain("SP.POP.0014")
    const young = age?.values.find((value) => value.id === "age_0_4")?.p ?? 0
    const olderChild =
      age?.values.find((value) => value.id === "age_10_14")?.p ?? 0
    expect(young).not.toBeCloseTo(olderChild, 4)
    expect(sex?.values.find((value) => value.id === "female")?.p).toBeCloseTo(
      0.4962
    )
    expect(
      vatican.attributes.some((attribute) => attribute.id === "marital_status")
    ).toBe(false)
  })

  it("returns fallback dataset for unknown country code", async () => {
    const fallback = await loadDatasetForCountry(defaultCountryCode)
    const unknown = await loadDatasetForCountry("zz_non_existing")

    expect(unknown.countryCode).toBe(fallback.countryCode)
    expect(unknown.version).toBe(fallback.version)
  })

  it("gives Türkiye distinct 5-year age shares and age-specific traits", async () => {
    const turkiye = await loadDatasetForCountry("turkiye")
    const age = turkiye.attributes.find(
      (attribute) => attribute.id === "age_band"
    )
    const age30 = age?.values.find((value) => value.id === "age_30_34")?.p ?? 0
    const age60 = age?.values.find((value) => value.id === "age_60_64")?.p ?? 0
    expect(age?.source ?? "").toContain("country series")
    expect(age30).toBeGreaterThan(age60)
    expect(age30 - age60).toBeGreaterThan(0.01)

    const smoker = turkiye.attributes.find(
      (attribute) => attribute.id === "smoker_status"
    )
    const education = turkiye.attributes.find(
      (attribute) => attribute.id === "education_level"
    )
    const height = turkiye.attributes.find(
      (attribute) => attribute.id === "height_band"
    )
    const marital = turkiye.attributes.find(
      (attribute) => attribute.id === "marital_status"
    )
    expect(smoker?.conditioning?.kind).toBe("adult_only")
    expect(education?.conditioning?.kind).toBe("attainment_25")
    expect(height?.conditioning?.kind).toBe("height_curve")
    expect(marital?.conditioning?.kind).toBe("marital_schedule")
    expect(marital?.year).toBe(2014)
    expect(marital?.source ?? "").toContain("World Marriage Data")
    if (marital?.conditioning?.kind === "marital_schedule") {
      expect(marital.conditioning.female?.age_30_34?.married).toBeCloseTo(
        0.872887,
        5
      )
      expect(marital.conditioning.male?.age_30_34?.married).toBeCloseTo(
        0.7946,
        4
      )
      const both = marital.conditioning.byAge?.age_30_34?.married ?? 0
      expect(both).toBeGreaterThan(0.7946)
      expect(both).toBeLessThan(0.872887)
    }

    const shares =
      age?.values.map((value) => ({ id: value.id, p: value.p })) ?? []
    if (smoker?.conditioning) {
      const marginal = populationMarginal(
        smoker.conditioning,
        smoker.values.map((value) => value.id),
        shares
      )
      const current = smoker.values.find(
        (value) => value.id === "current_smoker"
      )
      expect(current?.p).toBeCloseTo(marginal.current_smoker ?? 0, 6)
      expect(
        conditionalValueProbability(
          smoker.conditioning,
          "current_smoker",
          { age_band: "age_0_4" },
          shares
        )
      ).toBe(0)
    }

    const childSmoker = estimateHowManyLikeMe(turkiye, {
      age_band: "age_0_4",
      smoker_status: "current_smoker",
    })
    const adultSmoker = estimateHowManyLikeMe(turkiye, {
      age_band: "age_30_34",
      smoker_status: "current_smoker",
    })
    expect(childSmoker.expectedCount).toBeLessThan(1)
    expect(adultSmoker.expectedCount).toBeGreaterThan(100_000)

    const childDegree = estimateHowManyLikeMe(turkiye, {
      age_band: "age_0_4",
      education_level: "postgraduate",
    })
    const adultDegree = estimateHowManyLikeMe(turkiye, {
      age_band: "age_30_34",
      education_level: "postgraduate",
    })
    expect(childDegree.expectedCount).toBeLessThan(1)
    expect(adultDegree.expectedCount).toBeGreaterThan(childDegree.expectedCount)

    const ageOnly = estimateHowManyLikeMe(turkiye, { age_band: "age_0_4" })
    const shortChild = estimateHowManyLikeMe(turkiye, {
      age_band: "age_0_4",
      height_band: "under_120",
    })
    const tallChild = estimateHowManyLikeMe(turkiye, {
      age_band: "age_0_4",
      height_band: "height_170_174",
    })
    expect(shortChild.expectedCount).toBeGreaterThan(
      ageOnly.expectedCount * 0.8
    )
    expect(tallChild.expectedCount).toBeLessThan(ageOnly.expectedCount * 0.05)

    const marriedChild = estimateHowManyLikeMe(turkiye, {
      age_band: "age_0_4",
      marital_status: "married",
    })
    const marriedAdult = estimateHowManyLikeMe(turkiye, {
      age_band: "age_30_34",
      marital_status: "married",
    })
    expect(marriedChild.excludedAttributeIds).not.toContain("marital_status")
    expect(marriedChild.expectedCount).toBeLessThan(1)
    expect(marriedAdult.expectedCount).toBeGreaterThan(100_000)

    const withBlood = estimateHowManyLikeMe(turkiye, {
      age_band: "age_30_34",
      blood_type: "a_plus",
    })
    const adultAge = estimateHowManyLikeMe(turkiye, { age_band: "age_30_34" })
    expect(withBlood.expectedCount).toBeLessThan(adultAge.expectedCount)
    expect(withBlood.excludedAttributeIds).not.toContain("blood_type")
    expect(
      turkiye.attributes.some((attribute) => attribute.id === "mobile_os")
    ).toBe(false)
  })

  it("asks cited trait series and skips countries that have none", async () => {
    const turkiye = await loadDatasetForCountry("turkiye")
    const india = await loadDatasetForCountry("india")
    const poland = await loadDatasetForCountry("poland")
    const netherlands = await loadDatasetForCountry("netherlands")
    expect(
      turkiye.attributes
        .find((attribute) => attribute.id === "blood_type")
        ?.values.find((value) => value.id === "a_plus")?.p
    ).toBeCloseTo(0.3716, 3)
    expect(
      india.attributes.some((attribute) => attribute.id === "blood_type")
    ).toBe(false)
    expect(
      india.attributes.some((attribute) => attribute.id === "eye_color")
    ).toBe(false)
    expect(
      poland.attributes.some((attribute) => attribute.id === "eye_color")
    ).toBe(true)
    expect(
      netherlands.attributes.some((attribute) => attribute.id === "diet_type")
    ).toBe(true)
    expect(
      turkiye.attributes
        .find((attribute) => attribute.id === "sex")
        ?.values.some((value) => value.id === "other")
    ).toBe(false)
  })

  it("uses WHO abstainers for alcohol and smoking prevalence for tobacco smoking", async () => {
    const turkiye = await loadDatasetForCountry("turkiye")
    const india = await loadDatasetForCountry("india")
    const saudi = await loadDatasetForCountry("saudi_arabia")
    const turkeyAlcohol = turkiye.attributes.find(
      (attribute) => attribute.id === "alcohol_status"
    )
    const indiaSmoking = india.attributes.find(
      (attribute) => attribute.id === "smoker_status"
    )
    const saudiAlcohol = saudi.attributes.find(
      (attribute) => attribute.id === "alcohol_status"
    )
    expect(turkeyAlcohol?.conditioning?.kind).toBe("adult_only")
    if (turkeyAlcohol?.conditioning?.kind === "adult_only") {
      expect(turkeyAlcohol.conditioning.adult.never).toBeCloseTo(0.82801, 4)
      expect(turkeyAlcohol.conditioning.adult.former_drinker).toBeCloseTo(
        0.06878,
        4
      )
      expect(turkeyAlcohol.conditioning.adult.drinks).toBeCloseTo(0.10321, 4)
    }
    expect(turkeyAlcohol?.source ?? "").toContain("SA_0000001414")
    expect(turkeyAlcohol?.values.map((value) => value.id).sort()).toEqual([
      "drinks",
      "former_drinker",
      "never",
    ])
    expect(indiaSmoking?.conditioning?.kind).toBe("adult_only")
    if (indiaSmoking?.conditioning?.kind === "adult_only") {
      expect(indiaSmoking.conditioning.adult.current_smoker).toBeCloseTo(
        0.089,
        3
      )
      expect(indiaSmoking.conditioning.adult.not_smoking).toBeCloseTo(0.911, 3)
    }
    expect(indiaSmoking?.values.map((value) => value.id).sort()).toEqual([
      "current_smoker",
      "not_smoking",
    ])
    expect(
      indiaSmoking?.values.find((value) => value.id === "not_smoking")?.label.tr
    ).toBe("İçmiyor")
    expect(indiaSmoking?.label.tr).toBe("Sigara")
    expect(saudiAlcohol?.values.map((value) => value.id).sort()).toEqual([
      "drinks",
      "former_drinker",
      "never",
    ])
    const brazil = await loadDatasetForCountry("brazil")
    const brazilMarital = brazil.attributes.find(
      (attribute) => attribute.id === "marital_status"
    )
    expect(brazilMarital?.year).toBe(2010)
    expect(brazilMarital?.values.map((value) => value.id)).toContain(
      "consensual_union"
    )
    expect(
      brazilMarital?.values.find((value) => value.id === "consensual_union")
        ?.label.tr
    ).toBe("Birlikte yaşıyor")
    if (brazilMarital?.conditioning?.kind === "marital_schedule") {
      expect(brazilMarital.conditioning.female?.age_30_34?.married).toBeCloseTo(
        0.4004,
        4
      )
      expect(
        brazilMarital.conditioning.female?.age_30_34?.consensual_union
      ).toBeCloseTo(0.3035, 4)
    }
    const liechtenstein = await loadDatasetForCountry("liechtenstein")
    const liechtensteinReligion = liechtenstein.attributes.find(
      (attribute) => attribute.id === "religion"
    )
    expect(liechtensteinReligion?.year).toBe(2020)
    expect(liechtensteinReligion?.source ?? "").toContain("Volkszählung 2020")
    expect(
      liechtensteinReligion?.values.find((value) => value.id === "christianity")
        ?.p
    ).toBeCloseTo(30912 / 37502, 4)
  })

  it("omits alcohol when the only answer would be certain", async () => {
    for (const code of [
      "marshall_islands",
      "monaco",
      "palau",
      "san_marino",
      "south_sudan",
    ]) {
      const dataset = await loadDatasetForCountry(code)
      expect(
        dataset.attributes.some(
          (attribute) => attribute.id === "alcohol_status"
        )
      ).toBe(false)
    }
  })

  it("asks a trait only where a cited series exists", async () => {
    const cited = measuredTraits as Record<string, Record<string, unknown>>
    const traits = [
      "blood_type",
      "eye_color",
      "hair_color",
      "diet_type",
    ] as const
    const datasets = await Promise.all(
      countryCatalog.map((country) => loadDatasetForCountry(country.code))
    )
    expect(datasets).toHaveLength(195)
    for (const dataset of datasets) {
      expect(
        dataset.attributes.some((attribute) => attribute.id === "pet_ownership")
      ).toBe(false)
      for (const trait of traits) {
        const asked = dataset.attributes.some(
          (attribute) => attribute.id === trait
        )
        const hasSeries = Object.prototype.hasOwnProperty.call(
          cited[trait] ?? {},
          dataset.countryCode
        )
        expect(asked).toBe(hasSeries)
      }
    }
    const turkiye = datasets.find(
      (dataset) => dataset.countryCode === "turkiye"
    )
    expect(
      turkiye?.attributes.find((attribute) => attribute.id === "religion")
        ?.source
    ).toContain("2020 round")
    expect(
      turkiye?.attributes.find((attribute) => attribute.id === "smoker_status")
        ?.description?.en
    ).toContain("Ages under 15 are not asked")
  })
})
