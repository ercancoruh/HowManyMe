/**
 * One-off download of the WHO GHO series used by the attribute build.
 * Writes compact latest-year snapshots. Run from the repo root:
 *   npx tsx scripts/fetch-who-health.mts
 */
import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const sourcesDir = join(root, "src", "data", "sources")
const MAX_YEAR = 2026

const targets = [
  {
    file: "who_alcohol_abstainers_12m.json",
    indicator: "SA_0000001411",
  },
  {
    file: "who_alcohol_former.json",
    indicator: "SA_0000001414",
  },
  {
    file: "who_smoking_current.json",
    indicator: "M_Est_smk_curr_std",
  },
]

type GhoRow = {
  SpatialDim?: string
  TimeDim?: number
  NumericValue?: number | null
}

async function allRows(indicator: string): Promise<GhoRow[]> {
  const filter = "SpatialDimType eq 'COUNTRY' and Dim1 eq 'SEX_BTSX'"
  const select = "SpatialDim,TimeDim,NumericValue"
  let url: string | null =
    `https://ghoapi.azureedge.net/api/${indicator}?$filter=${encodeURIComponent(filter)}&$select=${select}`
  const rows: GhoRow[] = []
  while (url) {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${indicator} ${response.status}`)
    const payload = (await response.json()) as {
      value?: GhoRow[]
      "@odata.nextLink"?: string
    }
    rows.push(...(payload.value ?? []))
    url = payload["@odata.nextLink"] ?? null
  }
  return rows
}

function latestByIso3(rows: GhoRow[]): Record<string, { year: number; value: number }> {
  const best = new Map<string, { year: number; value: number }>()
  for (const row of rows) {
    const code = String(row.SpatialDim ?? "").toUpperCase()
    const year = Number(row.TimeDim)
    const value = Number(row.NumericValue)
    if (!/^[A-Z]{3}$/.test(code) || !Number.isFinite(year) || year > MAX_YEAR || !Number.isFinite(value)) {
      continue
    }
    const current = best.get(code)
    if (!current || year > current.year) {
      best.set(code, { year, value: Math.round(value * 1000) / 1000 })
    }
  }
  return Object.fromEntries([...best.entries()].sort((a, b) => a[0].localeCompare(b[0])))
}

for (const target of targets) {
  const rows = await allRows(target.indicator)
  const countries = latestByIso3(rows)
  writeFileSync(
    join(sourcesDir, target.file),
    JSON.stringify({ indicator: target.indicator, maxYear: MAX_YEAR, countries }, null, 2) + "\n",
  )
  console.log(target.file, Object.keys(countries).length, "from", rows.length)
}
