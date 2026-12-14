# HowManyMe

HowManyMe is a privacy-first, fully client-side website that estimates how many
people in a selected country may share your selected traits. The count uses
that country's population.

## Core principle

- No backend and no database.
- Answers stay in this tab until you leave or start over. They are not written to site storage.
- Copying a result link puts the answers that are not marked sensitive into the address hash. Blood type, smoking, alcohol, and religion stay out of the link. The hash is not sent as a page request.
- Country-conditioned static JSON datasets power all calculations.

## Formula

For selected attributes:

1. Multiply selected value probabilities.
2. Raise the product to `alpha` (`pAdjusted = pRaw ^ alpha`). `alpha` is below 1, so a probability that is already below 1 gets larger. That offsets traits that tend to occur together. It also applies when only one trait is selected.
3. Apply minimum floor to avoid literal zero.
4. Estimate count: `estimatedCount = countryPopulation * pAdjusted`. In each country file this baseline is stored in the `worldPopulation` field.

When age is selected, education, height, and marital status use the probability for that age instead of the population-wide share. Smoking, marriage, and alcohol are not asked under 15. From 15, smoking uses the adult rate. Education uses the 25+ attainment mix, and younger ages keep only levels that can be completed by then. Height follows a growth curve, and shifts when sex is selected. Marital status uses the country's age and sex schedule when one exists. The stored probability, used when age is not selected, is that age-weighted marginal. `alpha` is applied after this step, including when only one trait is selected.

Blood type, eye color, hair color, and diet are multiplied in only for countries with a cited series. Countries without that series are not asked those questions, and they are not filled with a world guess. Pet ownership is omitted. Phone operating system is not asked.

The app also shows a sensitivity band: each selected probability is widened by about 15% and compounded. That band is not a confidence interval.

## Data transparency

- Country catalog: `src/data/countries/index.json`
- Per-country datasets: `src/data/countries/<country>/attributes.json`
- Build script: `scripts/build-attributes.mts`
- Coverage report script: `scripts/data-quality-report.mts`
- Validation schema: `src/data/schema.ts`
- Data notes: `src/data/README.md`

### Data licensing and attribution

The MIT license covers this software. The derived JSON does not relicense World Bank, Our World in Data, or the other upstream datasets. Their terms still apply. Redistribution and citation notes are in [NOTICE.md](NOTICE.md).

## Development

```bash
npm install
npm run dev
```

### Quality checks

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

### Data pipeline checks

```bash
npm run data:build
npm run data:report
```

### GitHub Pages

On every push to `master` or `main`, [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds the site and pushes `dist/` to the **`gh-pages`** branch.

**One-time setup (required):**

1. Repo **Settings → Actions → General → Workflow permissions**: choose **Read and write permissions** (needed so the workflow can update the `gh-pages` branch).
2. Repo **Settings → Pages → Build and deployment**:
   - **Source**: **Deploy from a branch**
   - **Branch**: `gh-pages` / **/** (root folder)
3. Push these workflow changes and wait for the green check on the **Actions** tab (first deploy creates the `gh-pages` branch).

Live URL: [https://ercancoruh.github.io/HowManyMe/](https://ercancoruh.github.io/HowManyMe/) (may take a minute after the workflow finishes).

## License

MIT — see [LICENSE](LICENSE). That license covers the software. Derived data files do not relicense their upstream sources. Third-party terms and attribution are in [NOTICE.md](NOTICE.md); dataset sources are documented in [src/data/README.md](src/data/README.md).
