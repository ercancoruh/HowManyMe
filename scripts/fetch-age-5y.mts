/**
 * Writes src/data/sources/wb_age_5y_2023.json from World Bank 5-year populations.
 * Male and female counts are added. 65+ is the sum of 65–69, 70–74, 75–79, and 80+.
 * Run from the repo root: npx tsx scripts/fetch-age-5y.mts
 */
import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const outPath = join(root, "src", "data", "sources", "wb_age_5y_2023.json")

const YEAR = "2023"
const BANDS: { id: string; codes: string[] }[] = [
  { id: "age_0_4", codes: ["0004"] },
  { id: "age_5_9", codes: ["0509"] },
  { id: "age_10_14", codes: ["1014"] },
  { id: "age_15_19", codes: ["1519"] },
  { id: "age_20_24", codes: ["2024"] },
  { id: "age_25_29", codes: ["2529"] },
  { id: "age_30_34", codes: ["3034"] },
  { id: "age_35_39", codes: ["3539"] },
  { id: "age_40_44", codes: ["4044"] },
  { id: "age_45_49", codes: ["4549"] },
  { id: "age_50_54", codes: ["5054"] },
  { id: "age_55_59", codes: ["5559"] },
  { id: "age_60_64", codes: ["6064"] },
  { id: "age_65_plus", codes: ["6569", "7074", "7579", "80UP"] },
]

type WbRow = {
  country?: { id?: string }
  date?: string
  value: number | null
}

function indicatorCodes(): { indicator: string; bandId: string }[] {
  const jobs: { indicator: string; bandId: string }[] = []
  for (const band of BANDS) {
    for (const code of band.codes) {
      for (const sex of ["FE", "MA"]) {
        jobs.push({ indicator: `SP.POP.${code}.${sex}`, bandId: band.id })
      }
    }
  }
  return jobs
}

async function fetchIndicator(indicator: string): Promise<Map<string, number>> {
  const url =
    `https://api.worldbank.org/v2/country/all/indicator/${indicator}` +
    `?date=${YEAR}&format=json&per_page=20000`
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`World Bank request failed for ${indicator}: ${response.status}`)
  }
  const payload = (await response.json()) as [
    { pages?: number; message?: { value?: string }[] },
    WbRow[] | undefined,
  ]
  if (payload[0]?.message) {
    throw new Error(`World Bank rejected ${indicator}: ${JSON.stringify(payload[0].message)}`)
  }
  if ((payload[0]?.pages ?? 1) > 1) {
    throw new Error(`World Bank response for ${indicator} was paginated`)
  }
  const counts = new Map<string, number>()
  for (const row of payload[1] ?? []) {
    const iso2 = row.country?.id?.toLowerCase()
    if (!iso2 || typeof row.value !== "number" || Number.isNaN(row.value) || row.value < 0) {
      continue
    }
    counts.set(iso2, row.value)
  }
  return counts
}

async function main(): Promise<void> {
  const jobs = indicatorCodes()
  const required = jobs.length
  const bandByIso = new Map<string, { counts: Record<string, number>; parts: number }>()
  const workerCount = 6
  let cursor = 0

  async function worker(): Promise<void> {
    while (cursor < jobs.length) {
      const index = cursor
      cursor += 1
      const job = jobs[index]
      if (!job) return
      const counts = await fetchIndicator(job.indicator)
      for (const [iso2, value] of counts) {
        const current = bandByIso.get(iso2) ?? { counts: {}, parts: 0 }
        current.counts[job.bandId] = (current.counts[job.bandId] ?? 0) + value
        current.parts += 1
        bandByIso.set(iso2, current)
      }
      console.log(`${job.indicator}: ${counts.size} places`)
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()))

  const byIso2: Record<string, Record<string, number>> = {}
  for (const [iso2, entry] of bandByIso) {
    if (entry.parts !== required) continue
    const total = BANDS.reduce((sum, band) => sum + (entry.counts[band.id] ?? 0), 0)
    if (total <= 0) continue
    const counts: Record<string, number> = {}
    for (const band of BANDS) {
      counts[band.id] = entry.counts[band.id] ?? 0
    }
    byIso2[iso2] = counts
  }

  const snapshot = {
    year: Number(YEAR),
    description:
      "World Bank WDI population by 5-year age group, female SP.POP.*.FE plus male SP.POP.*.MA, calendar year 2023. age_65_plus sums 65–69, 70–74, 75–79, and 80+.",
    byIso2,
  }
  writeFileSync(outPath, JSON.stringify(snapshot, null, 2) + "\n", "utf8")
  console.log(`Wrote ${Object.keys(byIso2).length} places to ${outPath}`)
  const world = byIso2["1w"]
  const turkiye = byIso2.tr
  console.log("world", world)
  console.log("turkiye", turkiye)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
