import { useLayoutEffect, useRef } from "react"

import { AnimatedNumber } from "@/components/animated-number"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { EstimateResult } from "@/features/estimator/estimate"
import { SensitivityBand } from "@/features/results/SensitivityBand"
import { formatWholeNumber, oneInCount } from "@/features/results/formatCount"
import { fillTemplate } from "@/i18n/fill-template"
import { useI18n } from "@/i18n/useI18n"

type EstimateCardProps = {
  result: EstimateResult
  countryName: string
  asOfYear: number
  population: number
  excludedNote?: string
}

export function EstimateCard({
  result,
  countryName,
  asOfYear,
  population,
  excludedNote,
}: EstimateCardProps) {
  const { t, language } = useI18n()
  const headingRef = useRef<HTMLDivElement>(null)
  const scope = fillTemplate(t.estimateScope, {
    country: countryName,
    year: asOfYear,
  })
  const oneIn = oneInCount(population, result.expectedCount)
  const oneInText =
    oneIn === null
      ? null
      : fillTemplate(t.oneInLabel, { n: formatWholeNumber(oneIn, language) })

  useLayoutEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <Card className="overflow-visible border-primary/20 bg-gradient-to-br from-primary/[0.07] to-card shadow-md">
      <CardHeader>
        <CardTitle
          ref={headingRef}
          tabIndex={-1}
          className="rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t.resultTitle}
        </CardTitle>
        <CardDescription>{scope}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-sm text-muted-foreground">{t.estimatedPeople}</p>
          <p className="font-mono text-2xl font-semibold tracking-tight text-balance break-words tabular-nums sm:text-3xl">
            <AnimatedNumber
              value={result.expectedCount}
              format={(n) => formatWholeNumber(n, language)}
            />
          </p>
          {oneInText ? (
            <p className="text-sm text-muted-foreground">{oneInText}</p>
          ) : null}
          <p className="text-xs text-muted-foreground">{t.resultDescription}</p>
          {excludedNote ? (
            <p className="mt-2 text-xs text-pretty text-muted-foreground">
              {excludedNote}
            </p>
          ) : null}
        </div>
        <SensitivityBand low={result.lowCount} high={result.highCount} />
      </CardContent>
    </Card>
  )
}
