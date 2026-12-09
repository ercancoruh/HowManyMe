import { AnimatedNumber } from "@/components/animated-number"
import type { EstimateResult } from "@/features/estimator/estimate"
import { SensitivityBand } from "@/features/results/SensitivityBand"
import { formatWholeNumber, oneInCount } from "@/features/results/formatCount"
import {
  PANEL_FRAME_CLASS,
  PANEL_INNER_CLASS,
} from "@/features/wizard/panel-surface"
import { fillTemplate } from "@/i18n/fill-template"
import type { Dictionary, Language } from "@/i18n/types"

type LiveEstimateSidebarProps = {
  result: EstimateResult
  language: Language
  t: Dictionary
  countryName: string
  asOfYear: number
  population: number
  excludedNote?: string
}

export function LiveEstimateSidebar({
  result,
  language,
  t,
  countryName,
  asOfYear,
  population,
  excludedNote,
}: LiveEstimateSidebarProps) {
  const scope = fillTemplate(t.estimateScope, {
    country: countryName,
    year: asOfYear,
  })
  const oneIn = oneInCount(population, result.expectedCount)
  const oneInText =
    oneIn === null
      ? null
      : fillTemplate(t.oneInLabel, { n: formatWholeNumber(oneIn, language) })

  return (
    <div className={PANEL_FRAME_CLASS}>
      <div className={PANEL_INNER_CLASS}>
        <div className="shrink-0 border-b border-border/60 bg-gradient-to-r from-primary/[0.08] to-transparent px-3 py-2 sm:py-2.5">
          <h2 className="font-heading text-sm leading-tight font-semibold tracking-tight">
            {t.liveEstimateTitle}
          </h2>
          <p className="text-xs text-muted-foreground">{scope}</p>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-2.5 max-lg:space-y-2 max-lg:py-2 sm:space-y-4 sm:py-3">
          <div aria-live="polite" aria-atomic="true">
            <p className="text-xs text-muted-foreground">{t.estimatedPeople}</p>
            <p className="font-mono text-xl font-semibold tracking-tight text-balance break-words tabular-nums sm:text-2xl">
              <AnimatedNumber
                value={result.expectedCount}
                format={(n) => formatWholeNumber(n, language)}
              />
            </p>
            {oneInText ? (
              <p className="text-xs text-muted-foreground">{oneInText}</p>
            ) : null}
          </div>
          <SensitivityBand
            low={result.lowCount}
            high={result.highCount}
            compact
          />
          {excludedNote ? (
            <p className="text-xs text-pretty text-muted-foreground">
              {excludedNote}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
