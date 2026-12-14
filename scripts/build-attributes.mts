/**
 * Rebuilds src/data/attributes.json with sourced priors for country, age, world total,
 * and literature-based marginals for other traits. Run from repo root:
 *   npx tsx scripts/build-attributes.mts
 */
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
  populationMarginal,
  type AttributeConditioning,
} from "../src/data/conditioning.ts"
import { turkishCountryName } from "../src/data/country-names-tr.ts"

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, "..")
const attrsPath = join(root, "src", "data", "attributes.json")
const countriesDir = join(root, "src", "data", "countries")
const countriesIndexPath = join(countriesDir, "index.json")
const sourcesDir = join(root, "src", "data", "sources")
const lockPath = join(sourcesDir, "sources.lock.json")
const wbPath = join(sourcesDir, "world_bank_population_2023_snapshot.json")
const owidPath = join(sourcesDir, "owid_world_broad_age_2023.csv")
const age5yPath = join(sourcesDir, "wb_age_5y_2023.json")
const measuredTraitsPath = join(sourcesDir, "measured_traits.json")
const heightMenPath = join(sourcesDir, "owid_height_men.csv")
const heightWomenPath = join(sourcesDir, "owid_height_women.csv")
const whoAlcoholPath = join(sourcesDir, "who_alcohol_abstainers_12m.json")
const whoFormerPath = join(sourcesDir, "who_alcohol_former.json")
const whoSmokingPath = join(sourcesDir, "who_smoking_current.json")
const maritalPath = join(sourcesDir, "un_marital_by_age.json")
const religionCensusPath = join(sourcesDir, "religion_census.json")
const owidReligiousAnyPath = join(sourcesDir, "owid_religious_composition.csv")
const owidReligiousChristiansPath = join(sourcesDir, "owid_religion_christians.csv")
const owidReligiousMuslimsPath = join(sourcesDir, "owid_religion_muslims.csv")
const owidReligiousHindusPath = join(sourcesDir, "owid_religion_hindus.csv")
const owidReligiousBuddhistsPath = join(sourcesDir, "owid_religion_buddhists.csv")
const owidReligiousJewsPath = join(sourcesDir, "owid_religion_jews.csv")

/** World Bank `country.value` keys (lower case) for rows where label.en differs. */
const WB_NAME_BY_APP_ID: Record<string, string> = {
  bahamas: "bahamas, the",
  brunei: "brunei darussalam",
  congo: "congo, rep.",
  democratic_republic_of_the_congo: "congo, dem. rep.",
  egypt: "egypt, arab rep.",
  gambia: "gambia, the",
  iran: "iran, islamic rep.",
  kyrgyzstan: "kyrgyz republic",
  laos: "lao pdr",
  micronesia: "micronesia, fed. sts.",
  north_korea: "korea, dem. people's rep.",
  palestine: "west bank and gaza",
  russia: "russian federation",
  saint_kitts_and_nevis: "st. kitts and nevis",
  saint_lucia: "st. lucia",
  saint_vincent_and_the_grenadines: "st. vincent and the grenadines",
  slovakia: "slovak republic",
  somalia: "somalia, fed. rep.",
  south_korea: "korea, rep.",
  syria: "syrian arab republic",
  turkiye: "turkiye",
  venezuela: "venezuela, rb",
  vietnam: "viet nam",
  yemen: "yemen, rep.",
}

/**
 * Holy See is absent from World Bank WDI. Keep the fixed population and do not
 * borrow another territory's series. XK is Kosovo; using it attached Kosovo's
 * age, sex, and device shares to a population of 762.
 */
const POPULATION_OVERRIDE: Record<string, { population: number; iso2: string; iso3: string }> = {
  vatican_city: { population: 762, iso2: "", iso3: "VAT" },
}

type DatasetValue = { id: string; label: { en: string; tr: string }; p: number }
type DatasetAttribute = {
  id: string
  label: { en: string; tr: string }
  ui?: "radio" | "searchable_select"
  description?: { en: string; tr: string }
  values: DatasetValue[]
  optional?: boolean
  sensitive?: boolean
  source?: string
  year?: number
  weight?: number
  conditioning?: AttributeConditioning
}

type CountryFacts = {
  iso2: string
  iso3: string
  population: number
}

type WbIndicatorPoint = {
  value: number
  year: number
}

type Iso3SeriesPoint = {
  value: number
  year: number
}

type MobileOsShare = {
  android: number
  ios: number
  other: number
}

const WB_FEMALE_PCT = "SP.POP.TOTL.FE.ZS"
const AGE_SOURCE_COUNTRY =
  "World Bank WDI 5-year age groups, female plus male (2023 country series)"
const AGE_SOURCE_WORLD =
  "World Bank WDI 5-year age groups, female plus male (2023 World row)"
const WB_EDU_PRIMARY_PLUS = "SE.PRM.CUAT.ZS"
const WB_EDU_LOWER_SEC_PLUS = "SE.SEC.CUAT.LO.ZS"
const WB_EDU_UPPER_SEC_PLUS = "SE.SEC.CUAT.UP.ZS"
const WB_EDU_SHORT_PLUS = "SE.TER.CUAT.ST.ZS"
const WB_EDU_BACHELOR_PLUS = "SE.TER.CUAT.BA.ZS"
const WB_EDU_MASTER_PLUS = "SE.TER.CUAT.MS.ZS"

type AgeSnapshot = {
  year: number
  byIso2: Record<string, Record<string, number>>
}

function loadAgeSnapshot(): AgeSnapshot {
  return JSON.parse(readFileSync(age5yPath, "utf8")) as AgeSnapshot
}

function applyAgeCounts(values: DatasetValue[], counts: Record<string, number> | undefined): boolean {
  if (!counts) return false
  let total = 0
  for (const value of values) {
    const count = counts[value.id]
    if (typeof count !== "number" || Number.isNaN(count) || count < 0) return false
    total += count
  }
  if (total <= 0) return false
  for (const value of values) {
    value.p = (counts[value.id] ?? 0) / total
  }
  return true
}

function assignMarginal(values: DatasetValue[], marginal: Record<string, number>): void {
  for (const value of values) {
    value.p = marginal[value.id] ?? 0
  }
  normalizeValuesList(values)
}

function withSentence(source: string | undefined, sentence: string): string {
  const base = (source?.trim() ?? "").replace(/[.\s]+$/, "")
  if (base.includes(sentence)) return base
  return base.length > 0 ? `${base}. ${sentence}` : sentence
}

function finalizeAgeConditioning(attrs: DatasetAttribute[]): void {
  const age = attrs.find((attribute) => attribute.id === "age_band")
  if (!age) return
  const shares = age.values.map((value) => ({ id: value.id, p: value.p }))

  const smoker = attrs.find((attribute) => attribute.id === "smoker_status")
  if (smoker) {
    const adult = Object.fromEntries(smoker.values.map((value) => [value.id, value.p]))
    const conditioning: AttributeConditioning = {
      kind: "adult_only",
      childValueId: "not_smoking",
      adult,
    }
    smoker.conditioning = conditioning
    assignMarginal(
      smoker.values,
      populationMarginal(
        conditioning,
        smoker.values.map((value) => value.id),
        shares,
      ),
    )
    smoker.source = withSentence(
      smoker.source,
      "The figure is age-standardized current tobacco smoking from age 15. Former and never are not separated. Younger ages are counted as not smoking",
    )
    smoker.description = {
      en: "Current tobacco smoking from age 15. Smokeless tobacco is not included. Former and never are not separated. Younger ages are counted as not smoking.",
      tr: "15 yaşından itibaren sigara. Dumansız tütün dahil değil. Bırakan ile hiç içmemiş ayrılmıyor. Daha genç yaşlar içmiyor sayılır.",
    }
  }

  const alcohol = attrs.find((attribute) => attribute.id === "alcohol_status")
  if (alcohol) {
    const adult = Object.fromEntries(alcohol.values.map((value) => [value.id, value.p]))
    const conditioning: AttributeConditioning = {
      kind: "adult_only",
      childValueId: "never",
      adult,
    }
    alcohol.conditioning = conditioning
    assignMarginal(
      alcohol.values,
      populationMarginal(
        conditioning,
        alcohol.values.map((value) => value.id),
        shares,
      ),
    )
    const onlyNever = alcohol.values.length === 1 && alcohol.values[0]?.id === "never"
    const splitsFormer = alcohol.values.some((value) => value.id === "former_drinker" && value.p > 0)
    alcohol.source = withSentence(alcohol.source, "Under 15 is counted as never")
    alcohol.description = onlyNever
      ? {
          en: "Adults in this series are abstainers, so this is counted as never, including under 15.",
          tr: "Bu seride yetişkinler içmiyor. 15 yaş altı dahil, hiç içmez sayılır.",
        }
      : splitsFormer
        ? {
            en: "Never means no alcohol across life. Used to means a former drinker. Drinks means alcohol in the past 12 months. Under 15 is counted as never.",
            tr: "Hiç, yaşamı boyunca içmemiş demek. Bıraktı, eski içici demek. İçiyor, son 12 ayda içki içmiş demek. 15 yaş altı hiç içmez sayılır.",
          }
        : {
            en: "Never is the share with no alcohol in the past 12 months. Drinks is everyone else. Former and lifetime never are not separated. Under 15 is counted as never.",
            tr: "Hiç, son 12 ayda içki içmeyenlerin payı. İçiyor, kalan pay. Bırakan ile hiç içmemiş ayrılmıyor. 15 yaş altı hiç içmez sayılır.",
          }
  }

  const education = attrs.find((attribute) => attribute.id === "education_level")
  if (education) {
    const adult = Object.fromEntries(education.values.map((value) => [value.id, value.p]))
    const conditioning: AttributeConditioning = { kind: "attainment_25", adult }
    education.conditioning = conditioning
    assignMarginal(
      education.values,
      populationMarginal(
        conditioning,
        education.values.map((value) => value.id),
        shares,
      ),
    )
    education.source = withSentence(
      education.source,
      "The attainment mix is for ages 25 and older; younger ages keep only levels that can be completed by that age",
    )
    education.description = {
      en: "Choose your highest completed education level. Ages 25 and older use the country attainment mix. Younger ages include only levels that can be finished by then.",
      tr: "Tamamladığın en yüksek eğitim düzeyini seç. 25 yaş ve üzeri ülke dağılımını kullanır. Daha genç yaşlar yalnızca o yaşa kadar bitirilebilecek düzeyleri içerir.",
    }
  }

  const height = attrs.find((attribute) => attribute.id === "height_band")
  if (height) {
    const previous = height.conditioning
    const femaleMean = previous?.kind === "height_curve" ? previous.femaleMean : undefined
    const maleMean = previous?.kind === "height_curve" ? previous.maleMean : undefined
    const conditioning: AttributeConditioning = { kind: "height_curve", femaleMean, maleMean }
    height.conditioning = conditioning
    assignMarginal(
      height.values,
      populationMarginal(
        conditioning,
        height.values.map((value) => value.id),
        shares,
      ),
    )
    if (femaleMean !== undefined && maleMean !== undefined) {
      delete height.year
      height.source = `Age-specific height curve. Under 20: WHO growth-reference midpoints. Adults: NCD-RisC mean via OWID, women ${femaleMean.toFixed(1)} cm and men ${maleMean.toFixed(1)} cm (latest birth cohort in the file). Sd 7 cm when sex is selected, otherwise 11.35 cm.`
      height.description = {
        en: "Choose the 5 cm height bracket that best matches you. Children use a growth curve. Adults use this country's mean height.",
        tr: "Sana en uygun 5 cm'lik boy aralığını seç. Çocuklar büyüme eğrisiyle hesaplanır. Yetişkinler bu ülkenin boy ortalamasını kullanır.",
      }
    } else {
      height.source =
        "Age-specific height curve. Under 20: WHO growth-reference midpoints. Adults: mean 164.7 cm, sd 11.35. Selecting sex shifts adults by −5.7 cm (female) or +6.3 cm (male), sd 7. No country mean was available."
      height.year = 2024
      height.description = {
        en: "Choose the 5 cm height bracket that best matches you. Children use a growth curve, not the adult average. Selecting sex shifts the adult curve.",
        tr: "Sana en uygun 5 cm'lik boy aralığını seç. Çocuklar yetişkin ortalamasıyla değil, büyüme eğrisiyle hesaplanır. Cinsiyet seçmek yetişkin eğrisini kaydırır.",
      }
    }
  }

  const marital = attrs.find((attribute) => attribute.id === "marital_status")
  if (marital) {
    const previous = marital.conditioning
    const byAge = previous?.kind === "marital_schedule" ? previous.byAge : undefined
    const female = previous?.kind === "marital_schedule" ? previous.female : undefined
    const male = previous?.kind === "marital_schedule" ? previous.male : undefined
    const hasCountry = Boolean(byAge && female && male)
    const conditioning: AttributeConditioning = hasCountry
      ? { kind: "marital_schedule", byAge, female, male }
      : { kind: "marital_schedule" }
    marital.conditioning = conditioning
    assignMarginal(
      marital.values,
      populationMarginal(
        conditioning,
        marital.values.map((value) => value.id),
        shares,
      ),
    )
    marital.values = dropZeroValues(marital.values)
    normalizeValuesList(marital.values)
    if (hasCountry) {
      const separatesUnion = marital.values.some((value) => value.id === "consensual_union")
      marital.source = withSentence(
        marital.source,
        separatesUnion
          ? "Ages under 15 are counted as never married. Living together is a separate answer and is not included in married"
          : "Ages under 15 are counted as never married. Consensual unions are not included in married",
      )
      marital.description = separatesUnion
        ? {
            en: "Marital status in this country, by age and sex. Ages under 15 are never married. Living together is separate from married.",
            tr: "Bu ülkenin yaşa ve cinsiyete göre medeni durumu. 15 yaş altı hiç evlenmemiş sayılır. Birlikte yaşama evlilikten ayrıdır.",
          }
        : {
            en: "Marital status in this country, by age and sex. Ages under 15 are never married. Consensual unions are not counted as married.",
            tr: "Bu ülkenin yaşa ve cinsiyete göre medeni durumu. 15 yaş altı hiç evlenmemiş sayılır. Birlikte yaşama evli sayılmaz.",
          }
    } else {
      marital.source =
        "Global age schedule, not a country census. Ages under 15 are never married; marriage, separation, and widowhood rise with age. The country's age structure weights the marginal."
      delete marital.year
      marital.description = {
        en: "Choose a marital status. Ages under 15 are never married. The schedule is global; only the age weights come from this country.",
        tr: "Bir medeni durum seç. 15 yaş altı hiç evlenmemiş sayılır. Takvim küreseldir; yalnızca yaş ağırlıkları bu ülkeye aittir.",
      }
    }
  }
}

function verifyLockHashes(): void {
  const lock = JSON.parse(readFileSync(lockPath, "utf8")) as {
    files: { path: string; sha256: string }[]
  }
  for (const f of lock.files) {
    const full = join(sourcesDir, f.path)
    const hash = createHash("sha256").update(readFileSync(full)).digest("hex")
    if (hash !== f.sha256) {
      throw new Error(
        `sources.lock.json sha256 mismatch for ${f.path}: expected ${f.sha256}, got ${hash}. Update the lock file after refreshing sources.`,
      )
    }
  }
}

function parseOwidWorldRow(): {
  p65: number
  p25_64: number
  p15_24: number
  p5_14: number
  p0_4: number
  total: number
} {
  const text = readFileSync(owidPath, "utf8").trim().split(/\r?\n/)
  const header = text[0].split(",")
  const row = text[1].split(",")
  const idx = (name: string) => header.indexOf(name)
  const p65 = Number(row[idx("population__sex_all__age_65plus__variant_estimates")])
  const p25_64 = Number(row[idx("population__sex_all__age_25_64__variant_estimates")])
  const p15_24 = Number(row[idx("population__sex_all__age_15_24__variant_estimates")])
  const p5_14 = Number(row[idx("population__sex_all__age_5_14__variant_estimates")])
  const p0_4 = Number(row[idx("population__sex_all__age_0_4__variant_estimates")])
  const total = p65 + p25_64 + p15_24 + p5_14 + p0_4
  return { p65, p25_64, p15_24, p5_14, p0_4, total }
}

function buildCountryFacts(
  countryValues: { id: string; label: { en: string } }[],
): Map<string, CountryFacts> {
  const wb = JSON.parse(readFileSync(wbPath, "utf8")) as [
    unknown,
    { country: { id: string; value: string }; countryiso3code?: string; value: number | null }[],
  ]
  const rows = wb[1].filter(
    (r) =>
      r.country &&
      /^[A-Z]{2}$/.test(r.country.id) &&
      typeof r.value === "number" &&
      r.value > 0,
  )
  const rowsByWbName = new Map(
    rows.map((r) => [
      r.country.value.toLowerCase(),
      {
        iso2: r.country.id.toLowerCase(),
        iso3: String((r as { countryiso3code?: string }).countryiso3code ?? "").toUpperCase(),
        population: r.value as number,
      },
    ]),
  )
  const facts = new Map<string, CountryFacts>()
  for (const v of countryValues) {
    const populationOverride = POPULATION_OVERRIDE[v.id]
    if (populationOverride) {
      facts.set(v.id, populationOverride)
      continue
    }
    const alias = WB_NAME_BY_APP_ID[v.id]
    const key = (alias ?? v.label.en).toLowerCase()
    const row = rowsByWbName.get(key)
    if (row === undefined) {
      throw new Error(`No World Bank population match for country id=${v.id} key=${key}`)
    }
    facts.set(v.id, row)
  }
  return facts
}

function literaturePatches(): Record<
  string,
  Partial<{ source: string; year: number; description?: { en: string; tr: string } }> & {
    values: { id: string; p: number }[]
  }
> {
  return {
    sex: {
      source: "UN Population Division (WPP 2024 medium variant, global two-sex composition)",
      year: 2024,
      values: [
        { id: "female", p: 0.4962 },
        { id: "male", p: 0.5038 },
      ],
    },
    blood_type: {
      source:
        "Label list only. A country file includes blood type only when measured_traits.json has a cited series. These shares are not a world estimate.",
      year: 2022,
      values: [
        { id: "o_plus", p: 0.374 },
        { id: "a_plus", p: 0.357 },
        { id: "b_plus", p: 0.085 },
        { id: "ab_plus", p: 0.034 },
        { id: "o_minus", p: 0.063 },
        { id: "a_minus", p: 0.061 },
        { id: "b_minus", p: 0.017 },
        { id: "ab_minus", p: 0.008 },
      ],
    },
    eye_color: {
      source:
        "Label list only. A country file includes eye color only when measured_traits.json has a cited series. These shares are not a world estimate.",
      year: 2020,
      description: {
        en: "Illustrative world blend of national surveys; true joint distribution depends strongly on ancestry and geography.",
        tr: "Ulusal anketlerin dünya çapında birleştirilmiş kabaca karışımı; gerçek dağılım köken ve coğrafyaya göre güçlü şekilde değişir.",
      },
      values: [
        { id: "brown", p: 0.55 },
        { id: "blue", p: 0.18 },
        { id: "hazel", p: 0.1 },
        { id: "green", p: 0.07 },
        { id: "amber", p: 0.03 },
        { id: "gray", p: 0.04 },
        { id: "other", p: 0.03 },
      ],
    },
    hair_color: {
      source:
        "Label list only. A country file includes hair color only when measured_traits.json has a cited series. These shares are not a world estimate.",
      year: 2020,
      description: {
        en: "Black/dark hair categories dominate globally; light hair is rare outside European-descended populations.",
        tr: "Siyah/koyu saç kategorileri küresel olarak baskın; açık renkli saç Avrupa kökenli olmayan nüfuslarda nadirdir.",
      },
      values: [
        { id: "black", p: 0.52 },
        { id: "dark_brown", p: 0.22 },
        { id: "brown", p: 0.14 },
        { id: "blonde", p: 0.06 },
        { id: "red", p: 0.02 },
        { id: "auburn", p: 0.02 },
        { id: "gray_white", p: 0.02 },
      ],
    },
    education_level: {
      source: "UNESCO UIS & World Bank (ISCED-oriented adult attainment, rounded global mix)",
      year: 2022,
      values: [
        { id: "no_formal", p: 0.092 },
        { id: "primary", p: 0.168 },
        { id: "lower_secondary", p: 0.188 },
        { id: "upper_secondary", p: 0.262 },
        { id: "associate", p: 0.072 },
        { id: "bachelor", p: 0.148 },
        { id: "postgraduate", p: 0.07 },
      ],
    },
    marital_status: {
      source:
        "Label list only. A country file includes marital status only when un_marital_by_age.json has a complete four-way schedule. These shares are not a world estimate.",
      year: 2019,
      values: [
        { id: "never_married", p: 0.36 },
        { id: "married", p: 0.46 },
        { id: "separated_divorced", p: 0.12 },
        { id: "widowed", p: 0.06 },
      ],
    },
    smoker_status: {
      source: "WHO Global Report on Tobacco Prevalence (adults, rounded categories)",
      year: 2022,
      values: [
        { id: "current_smoker", p: 0.224 },
        { id: "not_smoking", p: 0.776 },
      ],
    },
    alcohol_status: {
      source: "WHO Global status report on alcohol and health (frequency classes mapped loosely)",
      year: 2018,
      values: [
        { id: "never", p: 0.35 },
        { id: "former_drinker", p: 0.15 },
        { id: "drinks", p: 0.5 },
      ],
    },
    religion: {
      source: "Pew Research Center, Global Religious Futures (2020 baseline, rounded)",
      year: 2020,
      values: [
        { id: "christianity", p: 0.311 },
        { id: "islam", p: 0.249 },
        { id: "hinduism", p: 0.152 },
        { id: "unaffiliated", p: 0.16 },
        { id: "buddhism", p: 0.066 },
        { id: "judaism", p: 0.002 },
        { id: "other_religion", p: 0.06 },
      ],
    },
    diet_type: {
      source:
        "Label list only. A country file includes diet only when measured_traits.json has a cited series. These shares are not a world estimate.",
      year: 2022,
      values: [
        { id: "omnivore", p: 0.88 },
        { id: "vegetarian", p: 0.07 },
        { id: "vegan", p: 0.02 },
        { id: "pescatarian", p: 0.02 },
        { id: "other_diet", p: 0.01 },
      ],
    },
    pet_ownership: {
      source:
        "Label list only. Pet ownership is omitted from country files. No exclusive person-level series was opened.",
      year: 2022,
      values: [
        { id: "no_pet", p: 0.52 },
        { id: "cat", p: 0.15 },
        { id: "dog", p: 0.16 },
        { id: "cat_and_dog", p: 0.06 },
        { id: "bird", p: 0.03 },
        { id: "fish", p: 0.03 },
        { id: "small_mammal", p: 0.02 },
        { id: "reptile", p: 0.01 },
        { id: "other_pet", p: 0.02 },
      ],
    },
    mobile_os: {
      source: "StatCounter GlobalStats mobile OS (device share, Jan–Dec 2024 average, rounded)",
      year: 2024,
      description: {
        en: "Reflects installed smartphone OS share, not people; many individuals own multiple devices.",
        tr: "Yüklü akıllı telefon işletim sistemi payını yansıtır, kişi sayısını değil; çoklu cihaz yaygındır.",
      },
      values: [
        { id: "android", p: 0.714 },
        { id: "ios", p: 0.272 },
        { id: "other_mobile_os", p: 0.014 },
      ],
    },
  }
}

function normalizeValuesList(values: { id: string; p: number }[]): void {
  const sum = values.reduce((a, v) => a + v.p, 0)
  for (const v of values) v.p /= sum
}

function assertSumNearOne(values: { p: number }[], label: string, tol = 1e-6): void {
  const sum = values.reduce((a, v) => a + v.p, 0)
  if (Math.abs(sum - 1) > tol) {
    throw new Error(`${label}: probabilities sum to ${sum}, expected 1`)
  }
}

async function fetchWorldBankIndicatorLatest(indicator: string): Promise<Map<string, WbIndicatorPoint>> {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=20000`
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`World Bank API request failed for ${indicator}: ${response.status}`)
  }
  const payload = (await response.json()) as [
    { page: number; pages: number; per_page: string; total: number },
    { countryiso3code: string; country: { id: string }; date: string; value: number | null }[],
  ]
  const rows = payload[1] ?? []
  const latestByIso2 = new Map<string, WbIndicatorPoint>()

  for (const row of rows) {
    const iso2 = row.country?.id?.toLowerCase()
    if (!iso2 || iso2.length !== 2) {
      continue
    }
    if (typeof row.value !== "number" || Number.isNaN(row.value)) {
      continue
    }
    const year = Number.parseInt(row.date, 10)
    if (Number.isNaN(year) || year > 2026) {
      continue
    }
    const current = latestByIso2.get(iso2)
    if (!current || year > current.year) {
      latestByIso2.set(iso2, { value: row.value, year })
    }
  }
  return latestByIso2
}

async function fetchWorldBankIndicatorSeries(
  indicator: string,
): Promise<Map<string, WbIndicatorPoint[]>> {
  const series = new Map<string, WbIndicatorPoint[]>()
  let page = 1
  let pages = 1
  while (page <= pages) {
    const url = `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=20000&page=${page}`
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`World Bank API request failed for ${indicator}: ${response.status}`)
    }
    const payload = (await response.json()) as [
      { pages: number },
      { country: { id: string }; date: string; value: number | null }[] | null,
    ]
    pages = Math.max(1, payload[0]?.pages ?? 1)
    for (const row of payload[1] ?? []) {
      const iso2 = row.country?.id?.toLowerCase()
      if (!iso2 || iso2.length !== 2) continue
      if (typeof row.value !== "number" || Number.isNaN(row.value)) continue
      const year = Number.parseInt(row.date, 10)
      if (Number.isNaN(year) || year > 2026) continue
      const points = series.get(iso2) ?? []
      points.push({ value: row.value, year })
      series.set(iso2, points)
    }
    page += 1
  }
  return series
}

function bestEducationYear(
  seriesByRung: Record<EduRung, Map<string, WbIndicatorPoint[]>>,
  iso2: string,
): { year: number; levels: Partial<Record<EduRung, number>> } | null {
  const byYear = new Map<number, Partial<Record<EduRung, number>>>()
  for (const step of EDU_LADDER) {
    for (const point of seriesByRung[step.rung].get(iso2) ?? []) {
      const row = byYear.get(point.year) ?? {}
      row[step.rung] = point.value
      byYear.set(point.year, row)
    }
  }
  let best: { year: number; count: number; levels: Partial<Record<EduRung, number>> } | null = null
  for (const [year, levels] of byYear) {
    const usable = { ...levels }
    if (usable.master !== undefined && usable.bachelor === undefined) delete usable.master
    const count = Object.keys(usable).length
    if (count === 0) continue
    if (!best || count > best.count || (count === best.count && year > best.year)) {
      best = { year, count, levels: usable }
    }
  }
  return best ? { year: best.year, levels: best.levels } : null
}

type MeasuredRow = {
  year?: number
  source: string
  description?: { en: string; tr: string }
  values: Record<string, number>
}

function loadMeasuredTraits(): Record<string, Record<string, MeasuredRow>> {
  return JSON.parse(readFileSync(measuredTraitsPath, "utf8")) as Record<string, Record<string, MeasuredRow>>
}

function latestHeightByIso3(csvPath: string): Map<string, { value: number; year: number }> {
  const lines = readFileSync(csvPath, "utf8").trim().split(/\r?\n/)
  const header = parseCsvRow(lines[0] ?? "")
  const codeIndex = header.indexOf("code")
  const yearIndex = header.indexOf("year")
  const valueIndex = header.length - 1
  const latest = new Map<string, { value: number; year: number }>()
  for (let index = 1; index < lines.length; index += 1) {
    const row = parseCsvRow(lines[index] ?? "")
    const code = (row[codeIndex] ?? "").trim().toUpperCase()
    if (!/^[A-Z]{3}$/.test(code)) continue
    const year = Number.parseInt(row[yearIndex] ?? "", 10)
    const value = Number.parseFloat(row[valueIndex] ?? "")
    if (Number.isNaN(year) || Number.isNaN(value)) continue
    const current = latest.get(code)
    if (!current || year > current.year) latest.set(code, { value, year })
  }
  return latest
}

function dropZeroValues(values: DatasetValue[]): DatasetValue[] {
  const kept = values.filter((value) => value.p > 0)
  return kept.length > 0 ? kept : values
}

function applyMeasuredRow(attribute: DatasetAttribute, row: MeasuredRow): void {
  const ids = new Set(Object.keys(row.values))
  attribute.values = attribute.values.filter((value) => ids.has(value.id))
  for (const value of attribute.values) value.p = row.values[value.id] ?? 0
  normalizeValuesList(attribute.values)
  attribute.source = row.source
  if (typeof row.year === "number") attribute.year = row.year
  else delete attribute.year
  if (row.description) attribute.description = row.description
}

function removeAttribute(attributes: DatasetAttribute[], id: string): void {
  const index = attributes.findIndex((attribute) => attribute.id === id)
  if (index >= 0) attributes.splice(index, 1)
}

function parseCsvRow(line: string): string[] {
  const values: string[] = []
  let current = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (ch === "," && !inQuotes) {
      values.push(current)
      current = ""
      continue
    }
    current += ch
  }
  values.push(current)
  return values
}

function parseOwidReligionLatestByIso3(csvPath: string): Map<string, Iso3SeriesPoint> {
  const lines = readFileSync(csvPath, "utf8").trim().split(/\r?\n/)
  const header = parseCsvRow(lines[0] ?? "")
  const codeIndex = header.indexOf("Code")
  const yearIndex = header.indexOf("Year")
  const valueIndex = header.length - 1
  const latest = new Map<string, Iso3SeriesPoint>()
  for (let i = 1; i < lines.length; i += 1) {
    const row = parseCsvRow(lines[i] ?? "")
    const code = (row[codeIndex] ?? "").trim().toUpperCase()
    if (code.length !== 3 || code.startsWith("OWID_") || code.startsWith("PEW_")) {
      continue
    }
    const year = Number.parseInt(row[yearIndex] ?? "", 10)
    const value = Number.parseFloat(row[valueIndex] ?? "")
    if (Number.isNaN(year) || Number.isNaN(value)) {
      continue
    }
    const current = latest.get(code)
    if (!current || year > current.year) {
      latest.set(code, { value, year })
    }
  }
  return latest
}

async function fetchStatcounterCountryMobileOsShare(iso2: string): Promise<MobileOsShare | null> {
  const url =
    `http://gs.statcounter.com/chart.php?device_hidden=mobile&statType_hidden=os` +
    `&region_hidden=${iso2.toUpperCase()}&multi-device=true&csv=1&granularity=yearly&fromYear=2024&toYear=2024`
  const response = await fetch(url)
  if (!response.ok) {
    return null
  }
  const text = await response.text()
  const lines = text.trim().split(/\r?\n/)
  if (lines.length < 2) {
    return null
  }
  let android = 0
  let ios = 0
  let other = 0
  for (let i = 1; i < lines.length; i += 1) {
    const row = parseCsvRow(lines[i] ?? "")
    const name = (row[0] ?? "").trim().toLowerCase()
    const value = Number.parseFloat(row[1] ?? "")
    if (Number.isNaN(value)) {
      continue
    }
    const p = Math.max(0, value / 100)
    if (name === "android") {
      android += p
    } else if (name === "ios") {
      ios += p
    } else {
      other += p
    }
  }
  const sum = android + ios + other
  if (sum <= 0) {
    return null
  }
  return {
    android: android / sum,
    ios: ios / sum,
    other: other / sum,
  }
}

async function fetchStatcounterMobileOsByIso2(
  iso2Codes: string[],
): Promise<Map<string, MobileOsShare>> {
  const out = new Map<string, MobileOsShare>()
  const workerCount = 12
  let cursor = 0

  async function worker(): Promise<void> {
    while (cursor < iso2Codes.length) {
      const idx = cursor
      cursor += 1
      const iso2 = iso2Codes[idx] ?? ""
      if (!iso2) continue
      const share = await fetchStatcounterCountryMobileOsShare(iso2)
      if (share) {
        out.set(iso2, share)
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()))
  return out
}

function applyCurrentSmoking(values: DatasetValue[], currentPct: number): DatasetValue[] {
  const current = Math.max(0, Math.min(1, currentPct / 100))
  const next = values
    .filter((value) => value.id === "current_smoker" || value.id === "not_smoking")
    .map((value) => ({ ...value }))
  for (const value of next) {
    if (value.id === "current_smoker") value.p = current
    if (value.id === "not_smoking") value.p = 1 - current
  }
  normalizeValuesList(next)
  return next
}

function applyAlcoholStatus(
  values: DatasetValue[],
  abstainPct: number,
  formerPct: number | undefined,
): DatasetValue[] {
  const abstain = Math.max(0, Math.min(1, abstainPct / 100))
  const former =
    formerPct === undefined ? 0 : Math.max(0, Math.min(abstain, formerPct / 100))
  const never = abstain - former
  const drinks = 1 - abstain
  const next = values
    .filter((value) => value.id === "never" || value.id === "former_drinker" || value.id === "drinks")
    .map((value) => ({ ...value }))
  for (const value of next) {
    if (value.id === "never") value.p = never
    if (value.id === "former_drinker") value.p = formerPct === undefined ? 0 : former
    if (value.id === "drinks") value.p = drinks
  }
  normalizeValuesList(next)
  return next
}

type MaritalCountry = {
  year: number
  byAge: Record<string, Record<string, number>>
  female: Record<string, Record<string, number>>
  male: Record<string, Record<string, number>>
}

function scheduleUsesConsensual(schedule: MaritalCountry): boolean {
  return [schedule.byAge, schedule.female, schedule.male].some((block) =>
    Object.values(block).some((row) => (row.consensual_union ?? 0) > 0),
  )
}

type ReligionCensusCountry = {
  year: number
  source: string
  counts: Record<string, number>
}

function loadReligionCensus(): Map<string, ReligionCensusCountry> {
  const raw = JSON.parse(readFileSync(religionCensusPath, "utf8")) as {
    countries: Record<string, ReligionCensusCountry>
  }
  return new Map(Object.entries(raw.countries))
}

function loadMaritalSchedules(): Map<string, MaritalCountry> {
  const raw = JSON.parse(readFileSync(maritalPath, "utf8")) as {
    countries: Record<string, MaritalCountry>
  }
  return new Map(Object.entries(raw.countries))
}

function loadWhoCountryLatest(filePath: string): Map<string, { year: number; value: number }> {
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as {
    countries: Record<string, { year: number; value: number }>
  }
  return new Map(Object.entries(raw.countries))
}

type EduRung = "primary" | "lower" | "upper" | "short" | "bachelor" | "master"

const EDU_LADDER: { rung: EduRung; bucket: string }[] = [
  { rung: "primary", bucket: "primary" },
  { rung: "lower", bucket: "lower_secondary" },
  { rung: "upper", bucket: "upper_secondary" },
  { rung: "short", bucket: "associate" },
  { rung: "bachelor", bucket: "bachelor" },
  { rung: "master", bucket: "postgraduate" },
]

function educationFromOneYear(
  levels: Partial<Record<EduRung, number>>,
): Record<string, number> | null {
  const raw: Partial<Record<EduRung, number>> = { ...levels }
  if (raw.master !== undefined && raw.bachelor === undefined) delete raw.master
  const present = EDU_LADDER.filter((step) => typeof raw[step.rung] === "number")
  if (present.length === 0) return null

  const capped: Partial<Record<EduRung, number>> = {}
  let ceiling = 100
  for (const step of present) {
    const value = Math.max(0, Math.min(ceiling, raw[step.rung] ?? 0))
    capped[step.rung] = value
    ceiling = value
  }

  const result: Record<string, number> = {
    no_formal: 0,
    primary: 0,
    lower_secondary: 0,
    upper_secondary: 0,
    associate: 0,
    bachelor: 0,
    postgraduate: 0,
  }
  const first = present[0]
  if (!first) return null
  result.no_formal = Math.max(0, 1 - (capped[first.rung] ?? 0) / 100)
  for (let index = 0; index < present.length; index += 1) {
    const step = present[index]
    const next = present[index + 1]
    if (!step) continue
    const current = (capped[step.rung] ?? 0) / 100
    const following = next ? (capped[next.rung] ?? 0) / 100 : 0
    result[step.bucket] = Math.max(0, current - following)
  }
  const sum = Object.values(result).reduce((total, value) => total + value, 0)
  if (sum <= 0) return null
  for (const key of Object.keys(result)) result[key] = (result[key] ?? 0) / sum
  return result
}

function stableVersionHash(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 12)
}

async function buildCountryDatasets(
  raw: Record<string, unknown>,
  ageSnapshot: AgeSnapshot,
): Promise<{
  index: {
    code: string
    label: { en: string; tr: string }
    datasetVersion: string
    datasetAsOfYear: number
    sourceCoverageScore: number
    lastUpdated: string
  }[]
  datasets: Record<string, Record<string, unknown>>
}> {
  const allAttributes = raw.attributes as DatasetAttribute[]
  const countryAttr = allAttributes.find((attribute) => attribute.id === "country")
  if (!countryAttr) {
    throw new Error("country attribute is required to build per-country datasets")
  }

  const baseAttributes = allAttributes.filter((attribute) => attribute.id !== "country")
  const wbFemale = await fetchWorldBankIndicatorLatest(WB_FEMALE_PCT)
  const whoAbstainers = loadWhoCountryLatest(whoAlcoholPath)
  const whoFormer = loadWhoCountryLatest(whoFormerPath)
  const whoSmoking = loadWhoCountryLatest(whoSmokingPath)
  const maritalSchedules = loadMaritalSchedules()
  const religionCensus = loadReligionCensus()
  const eduSeries = {
    primary: await fetchWorldBankIndicatorSeries(WB_EDU_PRIMARY_PLUS),
    lower: await fetchWorldBankIndicatorSeries(WB_EDU_LOWER_SEC_PLUS),
    upper: await fetchWorldBankIndicatorSeries(WB_EDU_UPPER_SEC_PLUS),
    short: await fetchWorldBankIndicatorSeries(WB_EDU_SHORT_PLUS),
    bachelor: await fetchWorldBankIndicatorSeries(WB_EDU_BACHELOR_PLUS),
    master: await fetchWorldBankIndicatorSeries(WB_EDU_MASTER_PLUS),
  }
  const measuredTraits = loadMeasuredTraits()
  const heightMen = latestHeightByIso3(heightMenPath)
  const heightWomen = latestHeightByIso3(heightWomenPath)
  const relAny = parseOwidReligionLatestByIso3(owidReligiousAnyPath)
  const relChristianity = parseOwidReligionLatestByIso3(owidReligiousChristiansPath)
  const relIslam = parseOwidReligionLatestByIso3(owidReligiousMuslimsPath)
  const relHinduism = parseOwidReligionLatestByIso3(owidReligiousHindusPath)
  const relBuddhism = parseOwidReligionLatestByIso3(owidReligiousBuddhistsPath)
  const relJudaism = parseOwidReligionLatestByIso3(owidReligiousJewsPath)
  const countryFacts = buildCountryFacts(countryAttr.values as { id: string; label: { en: string } }[])
  const statcounterMobileOs = await fetchStatcounterMobileOsByIso2(
    Array.from(
      new Set(
        Array.from(countryFacts.values())
          .map((facts) => facts.iso2.toLowerCase())
          .filter((iso2) => iso2.length === 2),
      ),
    ),
  )

  const datasets: Record<string, Record<string, unknown>> = {}
  const index: {
    code: string
    label: { en: string; tr: string }
    datasetVersion: string
    datasetAsOfYear: number
    sourceCoverageScore: number
    lastUpdated: string
  }[] = []

  for (const country of countryAttr.values) {
    const facts = countryFacts.get(country.id)
    if (!facts) {
      throw new Error(`Missing country facts for ${country.id}`)
    }
    const countryPopulation = Math.max(1, Math.round(facts.population))
    const attrs = structuredClone(baseAttributes)
    let coverageScore = 0.35

    const female = wbFemale.get(facts.iso2)
    const smoking = whoSmoking.get(facts.iso3)
    const abstainers = whoAbstainers.get(facts.iso3)
    const formerDrinkers = whoFormer.get(facts.iso3)
    const anyReligion = relAny.get(facts.iso3)
    const christianity = relChristianity.get(facts.iso3)
    const islam = relIslam.get(facts.iso3)
    const hinduism = relHinduism.get(facts.iso3)
    const buddhism = relBuddhism.get(facts.iso3)
    const judaism = relJudaism.get(facts.iso3)
    const mobileOs = statcounterMobileOs.get(facts.iso2.toLowerCase())
    const educationYear = facts.iso2 ? bestEducationYear(eduSeries, facts.iso2) : null

    const ageAttr = attrs.find((attribute) => attribute.id === "age_band")
    const ageCounts = facts.iso2 ? ageSnapshot.byIso2[facts.iso2] : undefined
    if (!ageCounts && facts.iso2) {
      console.warn(`No 5-year age counts for ${country.id} (${facts.iso2}); using the world age structure`)
    }
    if (ageAttr && applyAgeCounts(ageAttr.values, ageCounts)) {
      ageAttr.source = AGE_SOURCE_COUNTRY
      ageAttr.year = ageSnapshot.year
      coverageScore += 0.15
    }

    const sexAttr = attrs.find((attribute) => attribute.id === "sex")
    if (sexAttr && female) {
      const femaleShare = Math.max(0, Math.min(1, female.value / 100))
      for (const value of sexAttr.values) {
        if (value.id === "female") value.p = femaleShare
        if (value.id === "male") value.p = 1 - femaleShare
      }
      sexAttr.values = dropZeroValues(sexAttr.values)
      normalizeValuesList(sexAttr.values)
      sexAttr.source = `World Bank WDI ${WB_FEMALE_PCT} (${female.year})`
      sexAttr.year = female.year
      coverageScore += 0.1
    }

    const smokerAttr = attrs.find((attribute) => attribute.id === "smoker_status")
    if (smokerAttr && smoking) {
      smokerAttr.values = dropZeroValues(applyCurrentSmoking(smokerAttr.values, smoking.value))
      smokerAttr.source = `WHO GHO M_Est_smk_curr_std (${smoking.year}), age-standardized current tobacco smoking, both sexes`
      smokerAttr.year = smoking.year
      coverageScore += 0.1
    } else {
      removeAttribute(attrs, "smoker_status")
    }

    const alcoholAttr = attrs.find((attribute) => attribute.id === "alcohol_status")
    const formerSameYear =
      formerDrinkers && abstainers && formerDrinkers.year === abstainers.year && formerDrinkers.value <= abstainers.value
        ? formerDrinkers.value
        : undefined
    const distributedAlcohol =
      alcoholAttr && abstainers ? applyAlcoholStatus(alcoholAttr.values, abstainers.value, formerSameYear) : null
    if (alcoholAttr && abstainers && distributedAlcohol) {
      alcoholAttr.values = dropZeroValues(distributedAlcohol)
      const abstainSource = `WHO GHO SA_0000001411 (${abstainers.year}), past-12-month abstainers, age-standardized, both sexes`
      alcoholAttr.source =
        formerSameYear === undefined
          ? `${abstainSource}. Former drinkers are not separated from lifetime abstainers`
          : `${abstainSource}. WHO GHO SA_0000001414 (${abstainers.year}), former drinkers, age-standardized, both sexes. Never is abstainers minus former drinkers`
      alcoholAttr.year = abstainers.year
      coverageScore += 0.1
    } else {
      removeAttribute(attrs, "alcohol_status")
    }

    const religionAttr = attrs.find((attribute) => attribute.id === "religion")
    if (
      religionAttr &&
      anyReligion &&
      christianity &&
      islam &&
      hinduism &&
      buddhism &&
      judaism
    ) {
      const christianShare = Math.max(0, christianity.value / 100)
      const islamShare = Math.max(0, islam.value / 100)
      const hinduShare = Math.max(0, hinduism.value / 100)
      const buddhistShare = Math.max(0, buddhism.value / 100)
      const jewishShare = Math.max(0, judaism.value / 100)
      const affiliated = Math.max(0, Math.min(1, anyReligion.value / 100))
      const unaffiliated = Math.max(0, 1 - affiliated)
      const otherReligion = Math.max(
        0,
        affiliated - christianShare - islamShare - hinduShare - buddhistShare - jewishShare,
      )

      for (const value of religionAttr.values) {
        if (value.id === "christianity") value.p = christianShare
        if (value.id === "islam") value.p = islamShare
        if (value.id === "hinduism") value.p = hinduShare
        if (value.id === "buddhism") value.p = buddhistShare
        if (value.id === "judaism") value.p = jewishShare
        if (value.id === "unaffiliated") value.p = unaffiliated
        if (value.id === "other_religion") value.p = otherReligion
      }
      religionAttr.values = dropZeroValues(religionAttr.values)
      normalizeValuesList(religionAttr.values)
      religionAttr.source =
        "Pew 2025 religious composition by country via OWID. Other religions is the Pew remainder after Christians, Muslims, Hindus, Buddhists, and Jews. Folk religions are inside that remainder."
      religionAttr.year = Math.min(
        anyReligion.year,
        christianity.year,
        islam.year,
        hinduism.year,
        buddhism.year,
        judaism.year,
      )
      coverageScore += 0.15
    } else if (religionAttr && religionCensus.has(country.id)) {
      const census = religionCensus.get(country.id) as ReligionCensusCountry
      const total = Object.values(census.counts).reduce((sum, count) => sum + count, 0)
      if (total <= 0) throw new Error(`Religion census for ${country.id} has no counts`)
      for (const value of religionAttr.values) {
        value.p = (census.counts[value.id] ?? 0) / total
      }
      religionAttr.values = dropZeroValues(religionAttr.values)
      normalizeValuesList(religionAttr.values)
      religionAttr.source = census.source
      religionAttr.year = census.year
      religionAttr.description = {
        en: "Religious affiliation in this census. People who did not answer are left out. Faiths the census did not publish separately stay in other religions.",
        tr: "Bu sayımdaki din aidiyeti. Yanıt vermeyenler dışarıda. Sayımın ayrı yayımlamadığı inançlar diğer dinlerde kalır.",
      }
      coverageScore += 0.15
    } else {
      removeAttribute(attrs, "religion")
    }

    const mobileAttr = attrs.find((attribute) => attribute.id === "mobile_os")
    if (mobileAttr && mobileOs) {
      for (const value of mobileAttr.values) {
        if (value.id === "android") value.p = mobileOs.android
        if (value.id === "ios") value.p = mobileOs.ios
        if (value.id === "other_mobile_os") value.p = mobileOs.other
      }
      normalizeValuesList(mobileAttr.values)
      mobileAttr.source = "StatCounter GlobalStats mobile OS market share (2024 country-level)"
      mobileAttr.year = 2024
      coverageScore += 0.1
    }

    const educationAttr = attrs.find((attribute) => attribute.id === "education_level")
    const eduDist = educationYear ? educationFromOneYear(educationYear.levels) : null
    if (educationAttr && educationYear && eduDist) {
      for (const value of educationAttr.values) {
        value.p = eduDist[value.id] ?? 0
      }
      if (!educationYear.levels.primary) {
        const noFormal = educationAttr.values.find((value) => value.id === "no_formal")
        const first = EDU_LADDER.find((step) => educationYear.levels[step.rung] !== undefined)
        const below: Record<string, { en: string; tr: string }> = {
          lower: { en: "Below lower secondary", tr: "Ortaokul altı" },
          upper: { en: "Below upper secondary", tr: "Lise altı" },
          short: { en: "Below short-cycle tertiary", tr: "Kısa dönem yükseköğretim altı" },
          bachelor: { en: "Below a bachelor's degree", tr: "Lisans altı" },
          master: { en: "Below a master's degree", tr: "Yüksek lisans altı" },
        }
        const label = first ? below[first.rung] : undefined
        if (noFormal && label) noFormal.label = label
      }
      educationAttr.values = dropZeroValues(educationAttr.values)
      normalizeValuesList(educationAttr.values)
      const rungs = Object.keys(educationYear.levels).join(", ")
      educationAttr.source = `UNESCO UIS attainment via World Bank WDI, one year (${educationYear.year}), rungs: ${rungs}. Missing rungs are not filled with zero or with a world mix.`
      educationAttr.year = educationYear.year
      coverageScore += 0.1
    } else {
      removeAttribute(attrs, "education_level")
    }

    const men = heightMen.get(facts.iso3)
    const women = heightWomen.get(facts.iso3)
    const heightAttr = attrs.find((attribute) => attribute.id === "height_band")
    if (heightAttr && men && women) {
      heightAttr.conditioning = { kind: "height_curve", femaleMean: women.value, maleMean: men.value }
      heightAttr.year = Math.min(men.year, women.year)
    }

    const maritalSchedule = maritalSchedules.get(facts.iso3)
    const maritalAttr = attrs.find((attribute) => attribute.id === "marital_status")
    if (maritalAttr && maritalSchedule) {
      if (
        scheduleUsesConsensual(maritalSchedule) &&
        !maritalAttr.values.some((value) => value.id === "consensual_union")
      ) {
        const marriedIndex = maritalAttr.values.findIndex((value) => value.id === "married")
        maritalAttr.values.splice(Math.max(0, marriedIndex + 1), 0, {
          id: "consensual_union",
          label: { en: "Living together", tr: "Birlikte yaşıyor" },
          p: 0,
        })
      }
      maritalAttr.conditioning = {
        kind: "marital_schedule",
        byAge: maritalSchedule.byAge,
        female: maritalSchedule.female,
        male: maritalSchedule.male,
      }
      maritalAttr.year = maritalSchedule.year
      maritalAttr.source = `United Nations, DESA Population Division, World Marriage Data 2019, marital status by age and sex (${maritalSchedule.year}).`
      coverageScore += 0.1
    } else {
      removeAttribute(attrs, "marital_status")
    }

    for (const traitId of ["blood_type", "eye_color", "hair_color", "diet_type", "pet_ownership"]) {
      const row = measuredTraits[traitId]?.[country.id]
      const attribute = attrs.find((item) => item.id === traitId)
      if (attribute && row) applyMeasuredRow(attribute, row)
      else removeAttribute(attrs, traitId)
    }

    finalizeAgeConditioning(attrs)

    const payload = {
      countryCode: country.id,
      asOfYear: raw.asOfYear,
      worldPopulation: countryPopulation,
      alpha: raw.alpha,
      minProbabilityFloor: raw.minProbabilityFloor,
      attributes: attrs,
    }
    const version = stableVersionHash(payload)
    const dataset = {
      ...payload,
      version,
    }
    datasets[country.id] = dataset
    index.push({
      code: country.id,
      label: country.label,
      datasetVersion: version,
      datasetAsOfYear: raw.asOfYear as number,
      sourceCoverageScore: Number(Math.min(1, coverageScore).toFixed(2)),
      lastUpdated: new Date().toISOString().slice(0, 10),
    })
  }

  return { index, datasets }
}

async function main(): Promise<void> {
  verifyLockHashes()

  const raw = JSON.parse(readFileSync(attrsPath, "utf8")) as Record<string, unknown>
  const attributes = raw.attributes as Record<string, unknown>[]

  const ow = parseOwidWorldRow()
  raw.worldPopulation = Math.round(ow.total)
  raw.asOfYear = 2023

  const countryAttr = attributes.find((a) => (a as { id: string }).id === "country") as {
    values: { id: string; label: { en: string; tr: string }; p: number }[]
  }
  const countryFacts = buildCountryFacts(countryAttr.values)
  let popSum = 0
  for (const v of countryAttr.values) {
    const facts = countryFacts.get(v.id)
    if (!facts) throw new Error(`Missing population for ${v.id}`)
    popSum += facts.population
  }
  for (const v of countryAttr.values) {
    v.p = (countryFacts.get(v.id) as CountryFacts).population / popSum
    const turkish = turkishCountryName(v.id)
    if (!turkish) throw new Error(`Missing Turkish country name for ${v.id}`)
    v.label.tr = turkish
  }
  const countryRec = countryAttr as Record<string, unknown>
  countryRec.source = "World Bank WDI SP.POP.TOTL (2023), mapped to app country list"
  countryRec.year = 2023

  for (const attr of attributes) {
    const a = attr as Record<string, unknown> & { id: string; values: { id: string; p: number }[] }
    const lit = literaturePatches()[a.id]
    if (lit) {
      if (lit.source) a.source = lit.source
      if (lit.year !== undefined) a.year = lit.year
      if (lit.description) a.description = lit.description
      const byId = new Map(a.values.map((v) => [v.id, v]))
      for (const patch of lit.values) {
        const target = byId.get(patch.id) as { p: number } | undefined
        if (!target) throw new Error(`Missing value ${patch.id} in ${a.id}`)
        target.p = patch.p
      }
      normalizeValuesList(a.values as { id: string; p: number }[])
      assertSumNearOne(a.values, a.id)
    }
  }

  const ageSnapshot = loadAgeSnapshot()
  const templateAttributes = raw.attributes as DatasetAttribute[]
  const templateAge = templateAttributes.find((attribute) => attribute.id === "age_band")
  if (!templateAge || !applyAgeCounts(templateAge.values, ageSnapshot.byIso2["1w"])) {
    throw new Error("World 5-year age counts (iso2 1w) are missing from wb_age_5y_2023.json")
  }
  templateAge.source = AGE_SOURCE_WORLD
  templateAge.year = ageSnapshot.year
  templateAge.description = {
    en: "Choose the 5-year age bracket that includes your current age.",
    tr: "Yaşının dahil olduğu 5 yıllık aralığı seç.",
  }
  assertSumNearOne(templateAge.values, "age_band")

  const { index, datasets } = await buildCountryDatasets(raw, ageSnapshot)
  finalizeAgeConditioning(templateAttributes)
  rmSync(countriesDir, { recursive: true, force: true })
  mkdirSync(countriesDir, { recursive: true })
  writeFileSync(countriesIndexPath, JSON.stringify(index, null, 2) + "\n", "utf8")
  for (const [countryCode, dataset] of Object.entries(datasets)) {
    const folder = join(countriesDir, countryCode)
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, "attributes.json"), JSON.stringify(dataset, null, 2) + "\n", "utf8")
  }

  writeFileSync(attrsPath, JSON.stringify(raw, null, 2) + "\n", "utf8")
  console.log("Wrote", attrsPath)
  console.log("Wrote", countriesIndexPath, "and", Object.keys(datasets).length, "country datasets")
  console.log("worldPopulation", raw.worldPopulation, "asOfYear", raw.asOfYear)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
