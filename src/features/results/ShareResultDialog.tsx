import { DownloadSimple, Link } from "@phosphor-icons/react"
import { useEffect, useMemo, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { PopulationDataset } from "@/data/schema"
import type { EstimateResult, UserAnswers } from "@/features/estimator/estimate"
import { formatWholeNumber, oneInCount } from "@/features/results/formatCount"
import {
  paintShareCard,
  type ShareCardModel,
} from "@/features/results/share-card"
import { fillTemplate } from "@/i18n/fill-template"
import { useI18n } from "@/i18n/useI18n"

type ShareResultDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  dataset: PopulationDataset
  answers: UserAnswers
  result: EstimateResult
  countryName: string
  onCopyLink: () => void
  copied: boolean
}

export function ShareResultDialog({
  open,
  onOpenChange,
  dataset,
  answers,
  result,
  countryName,
  onCopyLink,
  copied,
}: ShareResultDialogProps) {
  const { t, language } = useI18n()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [themeStamp, setThemeStamp] = useState(0)

  const model = useMemo<ShareCardModel>(() => {
    const oneIn = oneInCount(dataset.worldPopulation, result.expectedCount)
    return {
      scope: fillTemplate(t.estimateScope, {
        country: countryName,
        year: dataset.asOfYear,
      }),
      countLabel: t.estimatedPeople,
      count: formatWholeNumber(result.expectedCount, language),
      oneIn:
        oneIn === null
          ? null
          : fillTemplate(t.oneInLabel, {
              n: formatWholeNumber(oneIn, language),
            }),
      rows: dataset.attributes.flatMap((attribute) => {
        const valueId = answers[attribute.id]
        if (typeof valueId !== "string") return []
        const value = attribute.values.find((item) => item.id === valueId)
        if (!value) return []
        return [
          {
            question: attribute.label[language],
            answer: value.label[language],
          },
        ]
      }),
      footnote: t.resultDescription,
    }
  }, [
    answers,
    countryName,
    dataset.asOfYear,
    dataset.attributes,
    dataset.worldPopulation,
    language,
    result.expectedCount,
    t,
  ])

  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    const observer = new MutationObserver(() => {
      setThemeStamp((stamp) => stamp + 1)
    })
    observer.observe(root, { attributes: true, attributeFilter: ["class"] })
    return () => observer.disconnect()
  }, [open])

  useEffect(() => {
    if (!open) return
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    const paint = () => {
      if (cancelled || !canvasRef.current) return
      paintShareCard(canvasRef.current, model)
    }
    void document.fonts.ready.then(paint)
    paint()
    return () => {
      cancelled = true
    }
  }, [model, open, themeStamp])

  const summary = [model.countLabel, model.count, model.oneIn, model.scope]
    .filter((part): part is string => Boolean(part))
    .concat(model.rows.map((row) => `${row.question} ${row.answer}`))
    .join(". ")

  const download = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `howmanyme-${dataset.countryCode}.png`
      link.click()
      URL.revokeObjectURL(url)
    }, "image/png")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t.shareDialogTitle}</DialogTitle>
          <DialogDescription>{t.shareDialogBody}</DialogDescription>
        </DialogHeader>
        <canvas
          ref={(node) => {
            canvasRef.current = node
            if (node) paintShareCard(node, model)
          }}
          width={1080}
          height={1080}
          role="img"
          aria-label={summary}
          className="block aspect-square w-full rounded-2xl border border-border/80"
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="flex-1" onClick={download}>
            <DownloadSimple />
            {t.shareDownload}
          </Button>
          <Button className="flex-1" onClick={onCopyLink}>
            <Link />
            {copied ? t.shareCopied : t.shareCopyLink}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
