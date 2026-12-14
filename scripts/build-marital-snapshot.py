"""Reduce UN World Marriage Data 2019 to the age and sex schedules the app can score.

Reads the official workbook from a local path (downloaded separately; it is not
committed) and writes src/data/sources/un_marital_by_age.json.

A country is included only when the latest year has both sexes, standard
five-year ages from 15–19 through 60–64, a 65+ group, and a marital
distribution that already sums near 100. Legal marriage stays "Married" only.
"Consensual union" or "Living together" is its own answer when the source
published exactly one of those labels. Combined labels such as "Married or in
consensual union" are skipped, because they cannot be split. Missing pieces
are not filled from another country or from a world mix.

65+ and the both-sex row are weighted with World Bank 2023 population counts.
"""

from __future__ import annotations

import json
import urllib.request
from collections import defaultdict
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "data" / "sources" / "un_marital_by_age.json"
WORKBOOK = Path(r"C:\Users\ercan\AppData\Local\Temp\wmd.xlsx")
ISO2_URL = "https://raw.githubusercontent.com/lukes/ISO-3166-Countries-with-Regional-Codes/master/slim-2/slim-2.csv"
ISO3_URL = "https://raw.githubusercontent.com/lukes/ISO-3166-Countries-with-Regional-Codes/master/slim-3/slim-3.csv"
WB_YEAR = "2023"
AGE_BANDS = [
    (15, "age_15_19", "1519"),
    (20, "age_20_24", "2024"),
    (25, "age_25_29", "2529"),
    (30, "age_30_34", "3034"),
    (35, "age_35_39", "3539"),
    (40, "age_40_44", "4044"),
    (45, "age_45_49", "4549"),
    (50, "age_50_54", "5054"),
    (55, "age_55_59", "5559"),
    (60, "age_60_64", "6064"),
]
OLDER = [("6569", 65, 69), ("7074", 70, 74), ("7579", 75, 79), ("80UP", 80, 999)]
PROCESS_RANK = {"census": 3, "estimate": 2, "register": 2, "survey": 1}


def fetch_json(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": "HowManyMe data build"})
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.loads(response.read().decode("utf-8"))


def fetch_text(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": "HowManyMe data build"})
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read().decode("utf-8")


def code_map(url: str, column: str) -> dict[int, str]:
    lines = fetch_text(url).splitlines()
    header = [cell.strip() for cell in lines[0].split(",")]
    if "country-code" not in header or column not in header:
        raise SystemExit(f"unexpected ISO header {header}")
    mapped: dict[int, str] = {}
    for line in lines[1:]:
        cells = [cell.strip() for cell in line.rsplit(",", 2)]
        if len(cells) != 3 or not cells[2].isdigit():
            continue
        mapped[int(cells[2])] = cells[1] if column != "name" else cells[0]
    return mapped


def load_iso() -> tuple[dict[int, str], dict[str, str]]:
    iso3_by_code = code_map(ISO3_URL, "alpha-3")
    iso2_by_code = code_map(ISO2_URL, "alpha-2")
    numeric_to_iso3 = {code: iso3.upper() for code, iso3 in iso3_by_code.items() if len(iso3) == 3}
    iso3_to_iso2 = {
        numeric_to_iso3[code]: iso2.lower()
        for code, iso2 in iso2_by_code.items()
        if code in numeric_to_iso3 and len(iso2) == 2
    }
    return numeric_to_iso3, iso3_to_iso2


def fetch_population(indicator: str) -> dict[str, float]:
    url = (
        "https://api.worldbank.org/v2/country/all/indicator/"
        f"{indicator}?date={WB_YEAR}&format=json&per_page=20000"
    )
    payload = fetch_json(url)
    counts: dict[str, float] = {}
    for row in payload[1] or []:
        iso2 = ((row.get("country") or {}).get("id") or "").lower()
        value = row.get("value")
        if len(iso2) == 2 and isinstance(value, (int, float)) and value >= 0:
            counts[iso2] = float(value)
    return counts


def load_weights(iso3_to_iso2: dict[str, str]) -> dict[str, dict[str, tuple[float, float]]]:
    """iso3 -> age id -> (female population, male population)."""
    cache = Path(r"C:\Users\ercan\AppData\Local\Temp\howmanyme-marital-weights.json")
    if cache.exists():
        cached = json.loads(cache.read_text(encoding="utf-8"))
        return {iso3: {age: (pair[0], pair[1]) for age, pair in ages.items()} for iso3, ages in cached.items()}
    jobs = [(f"SP.POP.{code}.FE", code, "f") for code, _, _ in OLDER]
    jobs += [(f"SP.POP.{code}.MA", code, "m") for code, _, _ in OLDER]
    for start, _age_id, code in AGE_BANDS:
        del start
        jobs.append((f"SP.POP.{code}.FE", code, "f"))
        jobs.append((f"SP.POP.{code}.MA", code, "m"))
    raw: dict[str, dict[str, float]] = defaultdict(dict)
    for indicator, code, sex in jobs:
        print("population", indicator)
        for iso2, value in fetch_population(indicator).items():
            raw[iso2][f"{code}:{sex}"] = value
    weights: dict[str, dict[str, tuple[float, float]]] = {}
    iso2_to_iso3 = {iso2: iso3 for iso3, iso2 in iso3_to_iso2.items()}
    for iso2, parts in raw.items():
        iso3 = iso2_to_iso3.get(iso2)
        if not iso3:
            continue
        ages: dict[str, tuple[float, float]] = {}
        for start, age_id, code in AGE_BANDS:
            del start
            female = parts.get(f"{code}:f")
            male = parts.get(f"{code}:m")
            if female is None or male is None or female + male <= 0:
                continue
            ages[age_id] = (female, male)
        female_65 = sum(parts.get(f"{code}:f", 0) for code, _, _ in OLDER)
        male_65 = sum(parts.get(f"{code}:m", 0) for code, _, _ in OLDER)
        if female_65 + male_65 > 0 and all(f"{code}:f" in parts and f"{code}:m" in parts for code, _, _ in OLDER):
            ages["age_65_plus"] = (female_65, male_65)
            for code, start, end in OLDER:
                del end
                ages[f"_{code}"] = (parts[f"{code}:f"], parts[f"{code}:m"])
        if ages:
            weights[iso3] = ages
    cache.write_text(
        json.dumps({iso3: {age: [female, male] for age, (female, male) in ages.items()} for iso3, ages in weights.items()}),
        encoding="utf-8",
    )
    return weights


SHARE_KEYS = ("never_married", "married", "consensual_union", "separated_divorced", "widowed")
KNOWN_STATUSES = {
    "Never married",
    "Single",
    "Married",
    "Widowed",
    "Divorced",
    "Separated",
    "Divorced or Separated",
    "Consensual union",
    "Living together",
    "Not living together",
}
UNION_STATUSES = ("Consensual union", "Living together")
COMBINED_STATUSES = (
    "Married or Living together",
    "Married or in consensual union",
    "Currently not married",
)


def shares_from_statuses(pairs: dict[str, float]) -> dict[str, float] | None:
    if any(status in pairs for status in COMBINED_STATUSES):
        return None
    unknown = [status for status in pairs if status not in KNOWN_STATUSES and not status.startswith("__")]
    if unknown:
        return None
    if "Never married" in pairs:
        never = pairs["Never married"]
    elif "Single" in pairs:
        never = pairs["Single"]
    else:
        return None
    if "Married" not in pairs or "Widowed" not in pairs:
        return None
    union_labels = [status for status in UNION_STATUSES if status in pairs]
    if len(union_labels) > 1:
        return None
    consensual = pairs[union_labels[0]] if union_labels else 0
    if "Divorced" in pairs or "Separated" in pairs or "Not living together" in pairs:
        separated = pairs.get("Divorced", 0) + pairs.get("Separated", 0) + pairs.get("Not living together", 0)
    elif "Divorced or Separated" in pairs:
        separated = pairs["Divorced or Separated"]
    else:
        separated = 0
    total = never + pairs["Married"] + pairs["Widowed"] + separated + consensual
    near_percent = 95 <= total <= 105
    near_fraction = 0.95 <= total <= 1.05
    if not near_percent and not near_fraction:
        return None
    return {
        "never_married": round(never / total, 6),
        "married": round(pairs["Married"] / total, 6),
        "consensual_union": round(consensual / total, 6),
        "separated_divorced": round(separated / total, 6),
        "widowed": round(pairs["Widowed"] / total, 6),
    }


def age_key(start: int, end: int) -> str | None:
    for band_start, age_id, _code in AGE_BANDS:
        if start == band_start and end == band_start + 4:
            return age_id
    if start == 65 and end == 69:
        return "65-69"
    if start == 70 and end == 74:
        return "70-74"
    if start == 75 and end == 79:
        return "75-79"
    if start == 80 and end >= 80:
        return "80+"
    if start == 75 and end >= 80:
        return "75+"
    if start == 65 and end >= 80:
        return "65+"
    return None


def combine(parts: dict[str, dict[str, float]], weights: list[tuple[str, float]]) -> dict[str, float] | None:
    if any(name not in parts for name, _weight in weights):
        return None
    total_weight = sum(weight for _name, weight in weights)
    if total_weight <= 0:
        return None
    combined = {key: 0.0 for key in SHARE_KEYS}
    for name, weight in weights:
        for key in combined:
            combined[key] += parts[name][key] * weight
    return {key: round(value / total_weight, 6) for key, value in combined.items()}


def schedule_for_group(cells: dict[str, dict[str, float]], weight_row: dict[str, tuple[float, float]], sex: str) -> dict[str, dict[str, float]] | None:
    schedule: dict[str, dict[str, float]] = {}
    for _start, age_id, _code in AGE_BANDS:
        parsed = shares_from_statuses(cells.get(age_id, {}))
        if not parsed:
            return None
        schedule[age_id] = parsed
    older_cells = {key: shares_from_statuses(value) for key, value in cells.items() if key in {"65-69", "70-74", "75-79", "80+", "75+", "65+"}}
    older_cells = {key: value for key, value in older_cells.items() if value}
    sex_index = 0 if sex == "female" else 1
    if "65+" in older_cells and not {"65-69", "70-74"} & set(older_cells):
        schedule["age_65_plus"] = older_cells["65+"]
        return schedule
    component_weights = {
        "65-69": weight_row.get("_6569", (0, 0))[sex_index],
        "70-74": weight_row.get("_7074", (0, 0))[sex_index],
        "75-79": weight_row.get("_7579", (0, 0))[sex_index],
        "80+": weight_row.get("_80UP", (0, 0))[sex_index],
    }
    component_weights["75+"] = component_weights["75-79"] + component_weights["80+"]
    if {"65-69", "70-74", "75-79", "80+"} <= set(older_cells):
        pieces = ["65-69", "70-74", "75-79", "80+"]
    elif {"65-69", "70-74", "75+"} <= set(older_cells):
        pieces = ["65-69", "70-74", "75+"]
    else:
        return None
    combined = combine(older_cells, [(name, component_weights[name]) for name in pieces])
    if not combined:
        return None
    schedule["age_65_plus"] = combined
    return schedule


def blend(female: dict[str, dict[str, float]], male: dict[str, dict[str, float]], weights: dict[str, tuple[float, float]]) -> dict[str, dict[str, float]] | None:
    both: dict[str, dict[str, float]] = {}
    for age_id in list(female):
        pair = weights.get(age_id)
        if not pair or age_id not in male:
            return None
        female_pop, male_pop = pair
        total = female_pop + male_pop
        if total <= 0:
            return None
        both[age_id] = {
            key: round((female[age_id][key] * female_pop + male[age_id][key] * male_pop) / total, 6)
            for key in female[age_id]
        }
    return both


def main() -> None:
    numeric_to_iso3, iso3_to_iso2 = load_iso()
    weights = load_weights(iso3_to_iso2)
    workbook = load_workbook(WORKBOOK, read_only=True, data_only=True)
    sheet = workbook["MARITAL_STATUS_BY_AGE"]
    rows = sheet.iter_rows(values_only=True)
    header = None
    for row in rows:
        if row and row[0] == "Country or area":
            header = list(row)
            break
    if not header:
        raise SystemExit("header row missing")
    index = {name: header.index(name) for name in header}
    # Same catalog can carry two extracts (for example DHS_HH and DHS_STATcompiler).
    # Those extracts are separate series. A series is one source and one consensual-union flag.
    SeriesKey = tuple[str, int, str, int, str, str]
    groups: dict[SeriesKey, dict[str, dict[str, float]]] = defaultdict(lambda: defaultdict(dict))
    union_flags: set[str] = set()
    process: dict[SeriesKey, str] = {}
    for row in rows:
        if row[index["Series_contains_Non-standard_AgeGroups"]] == 1:
            continue
        iso_code = row[index["ISO code"]]
        if not isinstance(iso_code, int):
            continue
        iso3 = numeric_to_iso3.get(iso_code)
        if not iso3 or iso3 not in weights:
            continue
        start = row[index["AgeStart"]]
        end = row[index["AgeEnd"]]
        value = row[index["DataValue"]]
        year = row[index["YearEnd"]]
        if not all(isinstance(item, (int, float)) for item in (start, end, value, year)):
            continue
        age = age_key(int(start), int(end))
        status = row[index["MaritalStatus"]]
        sex = {"Women": "female", "Men": "male"}.get(row[index["Sex"]])
        catalog = row[index["DataCatalog ID"]]
        source = str(row[index["Data Source"]] or "")
        unions = str(row[index["Including_consensual_unions"]] or "")
        union_flags.add(unions)
        if not age or not isinstance(status, str) or not sex or not isinstance(catalog, int):
            continue
        key = (iso3, int(year), sex, catalog, source, unions)
        bucket = groups[key][age]
        if status in bucket:
            groups[key][age]["__duplicate__"] = 1
        else:
            bucket[status] = float(value)
        process[key] = str(row[index["DataProcess"]] or "")

    schedules: dict[SeriesKey, dict[str, dict[str, float]]] = {}
    for key, cells in groups.items():
        if any("__duplicate__" in statuses for statuses in cells.values()):
            continue
        iso3, _year, sex, _catalog, _source, _unions = key
        schedule = schedule_for_group(cells, weights[iso3], sex)
        if schedule:
            schedules[key] = schedule

    # A year is usable only when one catalog and one source cover both sexes.
    # Mixing a women's extract with a different men's extract would invent a couple.
    pair_rank: dict[tuple[str, int, int, str, str], tuple[int, int, str]] = {}
    pair_sexes: dict[tuple[str, int, int, str, str], dict[str, dict[str, dict[str, float]]]] = defaultdict(dict)
    for key, schedule in schedules.items():
        iso3, year, sex, catalog, source, unions = key
        pair = (iso3, year, catalog, source, unions)
        pair_sexes[pair][sex] = schedule
        pair_rank[pair] = (PROCESS_RANK.get(process[key].lower(), 0), catalog, source)

    countries = {}
    for iso3 in sorted({pair[0] for pair in pair_sexes}):
        years = sorted({pair[1] for pair in pair_sexes if pair[0] == iso3}, reverse=True)
        for year in years:
            candidates = [
                pair
                for pair in pair_sexes
                if pair[0] == iso3 and pair[1] == year and "female" in pair_sexes[pair] and "male" in pair_sexes[pair]
            ]
            if not candidates:
                continue
            chosen = max(candidates, key=lambda pair: pair_rank[pair])
            sexes = pair_sexes[chosen]
            both = blend(sexes["female"], sexes["male"], weights[iso3])
            if not both:
                continue
            countries[iso3] = {
                "year": year,
                "byAge": both,
                "female": sexes["female"],
                "male": sexes["male"],
            }
            break

    for country in countries.values():
        blocks = (country["byAge"], country["female"], country["male"])
        used = any(row.get("consensual_union", 0) > 0 for block in blocks for row in block.values())
        if used:
            continue
        for block in blocks:
            for row in block.values():
                row.pop("consensual_union", None)

    OUT.write_text(json.dumps({"source": "UN DESA Population Division, World Marriage Data 2019", "countries": countries}, indent=2) + "\n", encoding="utf-8")
    turkey = countries.get("TUR", {})
    print("countries", len(countries))
    print("union flags", sorted(union_flags))
    print("TUR", turkey.get("year"), turkey.get("female", {}).get("age_30_34"), turkey.get("male", {}).get("age_30_34"))
    gap = (
        "AND", "ARG", "BHS", "BLR", "BOL", "BIH", "BRA", "COL", "CRI", "CUB", "DJI", "DOM",
        "ECU", "SLV", "HND", "KAZ", "MEX", "FSM", "MNG", "NRU", "NIC", "PLW", "PAN", "PRY",
        "PER", "RUS", "SOM", "TKM", "UKR", "URY", "UZB", "VUT", "VAT", "VEN",
    )
    for code in ("USA", "IND", "DEU", "SWE", "BRA", "COL", "MEX", "TUR"):
        row = countries.get(code)
        female = None if not row else row["female"]["age_30_34"]
        print(code, None if not row else (row["year"], female.get("married"), female.get("consensual_union")))
    print("gap now included", [code for code in gap if code in countries])
    print("gap still missing", [code for code in gap if code not in countries])
    print("with living together", sum(1 for row in countries.values() if any(age.get("consensual_union", 0) > 0 for age in row["byAge"].values())))


if __name__ == "__main__":
    main()
