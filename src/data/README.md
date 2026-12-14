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

`src/data/questions.manifest.json` lists `syntheticAttributeIds`. Right now that is only `mobile_os`: a device share, shown in the wizard and left out of the people count. Blood type, eye color, hair color, and diet are asked only where `src/data/sources/measured_traits.json` has a cited series, and those answers are multiplied in.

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
- **`smoker_status`**: WHO GHO age-standardized current tobacco smoking, both sexes, from age 15. The other answer is everyone else. Former and never are not separated. Countries without that series are not asked. Younger ages are counted as not smoking.
- **`alcohol_status`**: WHO past-12-month abstainers and, where the same year exists, former drinkers. Never is abstainers minus former drinkers. Drinks is everyone who drank in the past 12 months. There is no frequency split. Countries without an abstainer series are not asked.
- **`education_level`**: World Bank attainment is the 25+ mix. Younger ages keep only levels that can be completed by that age, renormalized from the country's 25+ mix.
- **`marital_status`**: United Nations World Marriage Data 2019, by age and sex, only when the published statuses already sum to about 100. Legal marriage is the "Married" row only. Living together is its own answer when the source published "Consensual union" or "Living together". Combined labels that mix the two are skipped. Ages under 15 are never married. Countries without that series are not asked.
- **Other traits**: Country series and short citations are applied in `scripts/build-attributes.mts`. Blood type, eye color, hair color, and diet come from `measured_traits.json` where a source was opened. Pet ownership has no open exclusive distribution, so the question is omitted. Education uses one UIS year and does not invent a missing rung. Adult height uses the NCD-RisC country mean from the OWID CSVs.

Regenerate datasets after editing sources or the script:

```bash
npm run data:build
```

Generate quality coverage report:

```bash
npm run data:report
```
