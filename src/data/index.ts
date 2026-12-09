import rawCountryCatalog from "@/data/countries/index.json"
import rawQuestionsManifest from "@/data/questions.manifest.json"
import { parseCountryCatalog, parsePopulationDataset, type PopulationDataset } from "@/data/schema"

type CountryDatasetModule = {
  default: unknown
}

type CountryDatasetLoader = () => Promise<CountryDatasetModule>

const countryDatasetLoaders = import.meta.glob<CountryDatasetModule>(
  "@/data/countries/*/attributes.json",
)

function countryCodeFromLoaderPath(path: string): string | undefined {
  const parts = path.replaceAll("\\", "/").split("/")
  if (parts.at(-1) !== "attributes.json") return undefined
  const code = parts.at(-2)
  return code ? code.toLowerCase() : undefined
}

const loaderByCountry = new Map<string, CountryDatasetLoader>()
for (const [path, loader] of Object.entries(countryDatasetLoaders)) {
  const code = countryCodeFromLoaderPath(path)
  if (code) loaderByCountry.set(code, loader)
}

export const countryCatalog = parseCountryCatalog(rawCountryCatalog)

export const defaultCountryCode =
  countryCatalog.find((country) => country.code === "turkiye")?.code ?? countryCatalog[0]?.code

if (!defaultCountryCode) {
  throw new Error("No country datasets available")
}

function orderAttributes(parsed: PopulationDataset): PopulationDataset {
  const orderedAttributes = rawQuestionsManifest.attributeOrder
    .map((id) => parsed.attributes.find((attribute) => attribute.id === id))
    .filter((attribute): attribute is PopulationDataset["attributes"][number] => attribute !== undefined)
  return { ...parsed, attributes: orderedAttributes }
}

const datasetCache = new Map<string, Promise<PopulationDataset>>()

export function loadDatasetForCountry(countryCode: string): Promise<PopulationDataset> {
  const requested = countryCode.toLowerCase()
  const code = loaderByCountry.has(requested) ? requested : defaultCountryCode
  const cached = datasetCache.get(code)
  if (cached) return cached

  const loader = loaderByCountry.get(code)
  if (!loader) {
    return Promise.reject(new Error(`No dataset loader for ${code}`))
  }

  const pending = loader()
    .then((mod) => orderAttributes(parsePopulationDataset(mod.default)))
    .catch((error: unknown) => {
      datasetCache.delete(code)
      throw error
    })
  datasetCache.set(code, pending)
  return pending
}
