export type AttributeConditioning =
  | {
      kind: "adult_only"
      childValueId: string
      adult: Record<string, number>
    }
  | { kind: "attainment_25"; adult: Record<string, number> }
  | { kind: "height_curve"; femaleMean?: number; maleMean?: number }
  | {
      kind: "marital_schedule"
      /** Both-sex schedule. Present only for a country with a complete census or survey. */
      byAge?: Record<string, Record<string, number>>
      female?: Record<string, Record<string, number>>
      male?: Record<string, Record<string, number>>
    }

export type AgeShare = { id: string; p: number }

const KNOWN_AGES = [
  "age_0_4",
  "age_5_9",
  "age_10_14",
  "age_15_19",
  "age_20_24",
  "age_25_29",
  "age_30_34",
  "age_35_39",
  "age_40_44",
  "age_45_49",
  "age_50_54",
  "age_55_59",
  "age_60_64",
  "age_65_plus",
] as const

const CHILD_AGES = new Set(["age_0_4", "age_5_9", "age_10_14"])
const AGE_25_PLUS = new Set([
  "age_25_29",
  "age_30_34",
  "age_35_39",
  "age_40_44",
  "age_45_49",
  "age_50_54",
  "age_55_59",
  "age_60_64",
  "age_65_plus",
])

/** Highest completed levels allowed before age 25. Ages 25+ use the adult mix. */
const EDUCATION_ALLOWED: Record<string, readonly string[]> = {
  age_0_4: ["no_formal"],
  age_5_9: ["no_formal"],
  age_10_14: ["no_formal", "primary"],
  age_15_19: ["no_formal", "primary", "lower_secondary", "upper_secondary"],
  age_20_24: [
    "no_formal",
    "primary",
    "lower_secondary",
    "upper_secondary",
    "associate",
    "bachelor",
  ],
}

/**
 * Global schedule, not a country census. Each row is renormalized.
 * Ages under 15 are never married. Widowhood rises only at older ages.
 */
const MARITAL_BY_AGE: Record<string, Record<string, number>> = {
  age_0_4: { never_married: 1, married: 0, separated_divorced: 0, widowed: 0 },
  age_5_9: { never_married: 1, married: 0, separated_divorced: 0, widowed: 0 },
  age_10_14: {
    never_married: 1,
    married: 0,
    separated_divorced: 0,
    widowed: 0,
  },
  age_15_19: {
    never_married: 0.95,
    married: 0.05,
    separated_divorced: 0,
    widowed: 0,
  },
  age_20_24: {
    never_married: 0.7,
    married: 0.28,
    separated_divorced: 0.02,
    widowed: 0,
  },
  age_25_29: {
    never_married: 0.4,
    married: 0.55,
    separated_divorced: 0.05,
    widowed: 0,
  },
  age_30_34: {
    never_married: 0.22,
    married: 0.68,
    separated_divorced: 0.09,
    widowed: 0.01,
  },
  age_35_39: {
    never_married: 0.14,
    married: 0.72,
    separated_divorced: 0.12,
    widowed: 0.02,
  },
  age_40_44: {
    never_married: 0.1,
    married: 0.72,
    separated_divorced: 0.14,
    widowed: 0.04,
  },
  age_45_49: {
    never_married: 0.08,
    married: 0.7,
    separated_divorced: 0.15,
    widowed: 0.07,
  },
  age_50_54: {
    never_married: 0.07,
    married: 0.68,
    separated_divorced: 0.15,
    widowed: 0.1,
  },
  age_55_59: {
    never_married: 0.06,
    married: 0.64,
    separated_divorced: 0.14,
    widowed: 0.16,
  },
  age_60_64: {
    never_married: 0.05,
    married: 0.6,
    separated_divorced: 0.13,
    widowed: 0.22,
  },
  age_65_plus: {
    never_married: 0.04,
    married: 0.48,
    separated_divorced: 0.1,
    widowed: 0.38,
  },
}

const ADULT_HEIGHT = { mean: 164.7, sd: 11.35 }
const HEIGHT_BY_AGE: Record<string, { mean: number; sd: number }> = {
  age_0_4: { mean: 92, sd: 18 },
  age_5_9: { mean: 122, sd: 10 },
  age_10_14: { mean: 150, sd: 11 },
  age_15_19: { mean: 166, sd: 9 },
}

const SEX_SHIFT: Record<string, { delta: number; sd: number }> = {
  female: { delta: -5.7, sd: 7 },
  male: { delta: 6.3, sd: 7 },
}

type HeightBand = { id: string; lo: number; hi: number }

function heightBands(): HeightBand[] {
  const bands: HeightBand[] = [
    { id: "under_120", lo: Number.NEGATIVE_INFINITY, hi: 119.5 },
  ]
  for (let start = 120; start <= 195; start += 5) {
    bands.push({
      id: `height_${start}_${start + 4}`,
      lo: start - 0.5,
      hi: start + 4.5,
    })
  }
  bands.push({
    id: "height_200_plus",
    lo: 199.5,
    hi: Number.POSITIVE_INFINITY,
  })
  return bands
}

const HEIGHT_BANDS = heightBands()

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1
  const ax = Math.abs(x)
  const a1 = 0.254829592
  const a2 = -0.284496736
  const a3 = 1.421413741
  const a4 = -1.453152027
  const a5 = 1.061405429
  const p = 0.3275911
  const t = 1 / (1 + p * ax)
  const y =
    1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax)
  return sign * y
}

function normCdf(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2))
}

function isKnownAge(ageId: string): boolean {
  return KNOWN_AGES.some((id) => id === ageId)
}

function shareOf(row: Record<string, number>, valueId: string): number {
  const sum = Object.values(row).reduce(
    (total, value) => total + Math.max(0, value),
    0
  )
  if (sum <= 0) return 0
  return Math.max(0, row[valueId] ?? 0) / sum
}

function adultHeight(
  sexId: string | undefined,
  femaleMean: number | undefined,
  maleMean: number | undefined
): { mean: number; sd: number } {
  if (femaleMean !== undefined && maleMean !== undefined) {
    if (sexId === "female") return { mean: femaleMean, sd: 7 }
    if (sexId === "male") return { mean: maleMean, sd: 7 }
    return { mean: (femaleMean + maleMean) / 2, sd: 11.35 }
  }
  const shift = sexId ? SEX_SHIFT[sexId] : undefined
  if (!shift) return ADULT_HEIGHT
  return { mean: ADULT_HEIGHT.mean + shift.delta, sd: shift.sd }
}

function heightCurve(
  ageId: string,
  sexId: string | undefined,
  femaleMean: number | undefined,
  maleMean: number | undefined
): { mean: number; sd: number } {
  const growing = HEIGHT_BY_AGE[ageId]
  if (!growing) return adultHeight(sexId, femaleMean, maleMean)
  const shift = sexId ? SEX_SHIFT[sexId] : undefined
  if (!shift || CHILD_AGES.has(ageId)) return growing
  const factor = ageId === "age_15_19" ? 0.5 : 1
  return { mean: growing.mean + shift.delta * factor, sd: shift.sd }
}

function heightProbability(
  ageId: string,
  sexId: string | undefined,
  valueId: string,
  femaleMean: number | undefined,
  maleMean: number | undefined
): number {
  const band = HEIGHT_BANDS.find((item) => item.id === valueId)
  if (!band) return 0
  const curve = heightCurve(ageId, sexId, femaleMean, maleMean)
  if (curve.sd <= 0) return 0
  const upper =
    band.hi === Number.POSITIVE_INFINITY
      ? 1
      : normCdf((band.hi - curve.mean) / curve.sd)
  const lower =
    band.lo === Number.NEGATIVE_INFINITY
      ? 0
      : normCdf((band.lo - curve.mean) / curve.sd)
  return Math.max(0, upper - lower)
}

function educationProbability(
  adult: Record<string, number>,
  ageId: string,
  valueId: string
): number {
  if (AGE_25_PLUS.has(ageId)) return shareOf(adult, valueId)
  const allowed = EDUCATION_ALLOWED[ageId]
  if (!allowed) return 0
  if (!allowed.includes(valueId)) return 0
  const limited: Record<string, number> = {}
  for (const id of allowed) limited[id] = adult[id] ?? 0
  const sum = Object.values(limited).reduce(
    (total, value) => total + Math.max(0, value),
    0
  )
  if (sum <= 0) return 1 / allowed.length
  return Math.max(0, limited[valueId] ?? 0) / sum
}

export function conditionalValueProbability(
  conditioning: AttributeConditioning,
  valueId: string,
  answers: { age_band?: string; sex?: string },
  ageShares: AgeShare[] | undefined
): number | undefined {
  if (conditioning.kind === "adult_only") {
    const ageId = answers.age_band
    if (!ageId || !isKnownAge(ageId)) return undefined
    if (CHILD_AGES.has(ageId))
      return valueId === conditioning.childValueId ? 1 : 0
    return shareOf(conditioning.adult, valueId)
  }

  if (conditioning.kind === "attainment_25") {
    const ageId = answers.age_band
    if (!ageId || !isKnownAge(ageId)) return undefined
    return educationProbability(conditioning.adult, ageId, valueId)
  }

  if (conditioning.kind === "marital_schedule") {
    const ageId = answers.age_band
    if (!ageId || !isKnownAge(ageId)) return undefined
    if (CHILD_AGES.has(ageId)) return valueId === "never_married" ? 1 : 0
    const hasCountry = Boolean(
      conditioning.byAge || conditioning.female || conditioning.male
    )
    let row: Record<string, number> | undefined
    if (answers.sex === "female") row = conditioning.female?.[ageId]
    else if (answers.sex === "male") row = conditioning.male?.[ageId]
    if (!row) row = conditioning.byAge?.[ageId]
    if (!row && !hasCountry) row = MARITAL_BY_AGE[ageId]
    if (!row) return undefined
    return shareOf(row, valueId)
  }

  const femaleMean =
    conditioning.kind === "height_curve" ? conditioning.femaleMean : undefined
  const maleMean =
    conditioning.kind === "height_curve" ? conditioning.maleMean : undefined
  const ageId = answers.age_band
  if (ageId) {
    if (!isKnownAge(ageId)) return undefined
    return heightProbability(ageId, answers.sex, valueId, femaleMean, maleMean)
  }
  if (!answers.sex || !ageShares || ageShares.length === 0) return undefined
  return ageShares.reduce(
    (total, age) =>
      total +
      age.p *
        heightProbability(age.id, answers.sex, valueId, femaleMean, maleMean),
    0
  )
}

export function populationMarginal(
  conditioning: AttributeConditioning,
  valueIds: string[],
  ageShares: AgeShare[]
): Record<string, number> {
  const totals: Record<string, number> = {}
  for (const id of valueIds) totals[id] = 0
  for (const age of ageShares) {
    for (const id of valueIds) {
      const probability = conditionalValueProbability(
        conditioning,
        id,
        { age_band: age.id },
        ageShares
      )
      totals[id] += age.p * (probability ?? 0)
    }
  }
  const sum = Object.values(totals).reduce((total, value) => total + value, 0)
  if (sum <= 0) return totals
  for (const id of valueIds)
    totals[id] = Math.min(1, Math.max(0, totals[id] / sum))
  return totals
}
