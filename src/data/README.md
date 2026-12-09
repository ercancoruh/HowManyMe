# Data Notes

This project uses country-conditioned static datasets:

- `src/data/countries/index.json` (country catalog and coverage score)
- `src/data/countries/<country>/attributes.json` (runtime dataset per country)

## Fields

- `countryCode`: dataset country id.
- `version`: content hash used for cache/persist invalidation.
- `worldPopulation`: country baseline population for the estimate.
- `asOfYear`: reference year for baseline.
- `alpha`: exponent on the product of selected probabilities. Below 1, it increases a probability that is already below 1.
- `minProbabilityFloor`: lower bound to avoid hard zero probability.
- `attributes[]`: trait definitions and value probabilities.

## Source policy

Each attribute can include:

- `source`: public data source name.
- `year`: source year.
- `optional`: if users can safely skip the question.
- `sensitive`: if trait can be privacy-sensitive in some regions.

`src/data/questions.manifest.json` lists `syntheticAttributeIds`. Those traits are the same global prior in every country. The app shows them and does not multiply them into the estimate.

## Update policy

When updating data:

1. Keep probabilities in the `[0,1]` range.
2. Ensure each attribute value list has realistic distribution coverage.
3. Keep source and year metadata current.
4. Validate by running `npm run typecheck` and `npm run test`.

## Licensing and attribution (upstream data)

World Bank and Our World in Data materials are processed under their respective terms. See the repository root [NOTICE.md](../../NOTICE.md) for links to official terms and citation guidance.

## Rebuilding from sources

Committed inputs live under `src/data/sources/` (see `sources.lock.json` for URLs and SHA-256 checksums).

- **Country shares and `worldPopulation`**: World Bank WDI `SP.POP.TOTL` (2023 snapshot). Vatican City uses a fixed population of 762. It has no World Bank country code. `XK` is Kosovo and must not be used for the Holy See; age, sex, and phone share stay on the global prior.
- **`age_band`**: 5-year counts for 2023, female plus male, from `src/data/sources/wb_age_5y_2023.json` (`scripts/fetch-age-5y.mts`). `65+` adds 65–69, 70–74, 75–79, and 80+. Countries missing from that file, including Vatican City, keep the World row. Refresh the file, then update its SHA-256 in `sources.lock.json`, before rebuilding.
- **`height_band`**: 5 cm bins. Ages under 20 use a WHO growth-reference curve. Adults use mean 164.7 cm and sd 11.35. A selected sex shifts adults by −5.7 cm (female) or +6.3 cm (male), with sd 7. The stored share is the age-weighted mixture (`src/data/conditioning.ts`).
- **`smoker_status`**: the country adult rate applies from age 15. Younger ages are never smoked. The stored share is the age-weighted mixture.
- **`education_level`**: World Bank attainment is the 25+ mix. Younger ages keep only levels that can be completed by that age, renormalized from the country's 25+ mix.
- **`marital_status`**: a global age schedule, not a country census. Ages under 15 are never married. The country's age structure weights the stored share, so this trait is included in the count.
- **Other traits**: Literature-based priors and short citations are maintained in `literaturePatches()` inside `scripts/build-attributes.mts` (Pew, WHO, UNESCO/UIS, StatCounter, Findex, etc.). Some items (eye colour, hair colour, diet, pets, blood type) are explicitly **synthetic global marginals**, not census counts.

Regenerate datasets after editing sources or the script:

```bash
npm run data:build
```

Generate quality coverage report:

```bash
npm run data:report
```
