import { AnimatedNumber } from "@/components/animated-number"
import { formatWholeNumber } from "@/features/results/formatCount"
import { useI18n } from "@/i18n/useI18n"

type SensitivityBandProps = {
  low: number
  high: number
  compact?: boolean
}

export function SensitivityBand({ low, high, compact = false }: SensitivityBandProps) {
  const { t, language } = useI18n()
  const bothBelowOne = low < 1 && high < 1

  return (
    <div className="text-sm text-muted-foreground">
      <p className={compact ? "text-xs" : undefined}>{t.rangeLabel}</p>
      <p className="font-mono font-medium break-words text-balance text-foreground tabular-nums">
        {bothBelowOne ? (
          formatWholeNumber(low, language)
        ) : (
          <>
            <AnimatedNumber value={low} format={(n) => formatWholeNumber(n, language)} />
            {" – "}
            <AnimatedNumber value={high} format={(n) => formatWholeNumber(n, language)} />
          </>
        )}
      </p>
      {compact ? null : <p className="mt-1 text-xs text-pretty">{t.rangeHint}</p>}
    </div>
  )
}
