import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { SearchableSelect } from "@/components/searchable-select"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  countryCatalog,
  defaultCountryCode,
  loadDatasetForCountry,
} from "@/data"
import { isSyntheticAttribute } from "@/data/synthetic-attributes"
import type { PopulationDataset } from "@/data/schema"
import {
  ESTIMATE_NOTE_BASELINE,
  formatEstimateNote,
} from "@/features/estimator/estimate-notes"
import { estimateHowManyLikeMe } from "@/features/estimator/estimate"
import { EstimateCard } from "@/features/results/EstimateCard"
import { offeredAttributeValues } from "@/features/wizard/applicable-steps"
import { useWizardState } from "@/features/wizard/hooks/useWizardState"
import {
  clearWizardHistory,
  publishShareUrl,
  readCountryFromLocation,
  replaceWizardHistory,
} from "@/features/wizard/persist"
import { fillTemplate, formatAlpha } from "@/i18n/fill-template"
import { LiveEstimateSidebar } from "@/features/wizard/LiveEstimateSidebar"
import { WizardAnswerTrail } from "@/features/wizard/WizardAnswerTrail"
import { WizardOptionCard } from "@/features/wizard/WizardOptionCard"
import type { Language } from "@/i18n/types"
import { useI18n } from "@/i18n/useI18n"
import {
  PANEL_FRAME_CLASS,
  PANEL_INNER_CLASS,
} from "@/features/wizard/panel-surface"
import { fadeSlideVariants, springSoft } from "@/lib/motion-presets"

function WizardShell(props: { center: ReactNode; sideRail: ReactNode }) {
  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4 lg:grid lg:h-full lg:grid-cols-12 lg:items-stretch lg:gap-4">
      <section className="order-2 flex min-h-0 min-w-0 flex-1 flex-col lg:order-1 lg:col-span-8 lg:h-full lg:min-h-0">
        {props.center}
      </section>
      <aside className="order-1 flex min-h-0 shrink-0 flex-col gap-2 lg:order-2 lg:col-span-4 lg:h-full lg:min-h-0 lg:gap-4">
        {props.sideRail}
      </aside>
    </div>
  )
}

function FocusedQuestionTitle(props: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const focus = () => ref.current?.focus({ preventScroll: true })
    focus()
    const timer = window.setTimeout(focus, 0)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <h2
      ref={ref}
      tabIndex={-1}
      className="rounded-sm font-heading text-lg leading-snug font-semibold tracking-tight text-balance focus-visible:ring-2 focus-visible:ring-ring"
    >
      {props.children}
    </h2>
  )
}

function countryFromLocation(): string | null {
  const code = readCountryFromLocation()
  if (!code) return null
  return countryCatalog.some((country) => country.code === code) ? code : null
}

export function WizardPage() {
  const [selectedCountryCode, setSelectedCountryCode] = useState<string | null>(
    countryFromLocation
  )
  const selectedCountry = countryCatalog.find(
    (country) => country.code === selectedCountryCode
  )

  if (!selectedCountry) {
    return (
      <WizardShell
        sideRail={<div />}
        center={
          <CountrySelectionStep
            initialCountryCode={countryFromLocation() ?? defaultCountryCode}
            onContinue={(countryCode) => {
              replaceWizardHistory({
                stepIndex: 0,
                isComplete: false,
                answers: {},
                countryCode,
              })
              setSelectedCountryCode(countryCode)
            }}
          />
        }
      />
    )
  }

  return (
    <CountryDatasetGate
      key={selectedCountry.code}
      countryCode={selectedCountry.code}
      countryName={selectedCountry.label}
      onResetToCountryStep={() => {
        clearWizardHistory()
        setSelectedCountryCode(null)
      }}
    />
  )
}

function excludedNoteFor(
  ids: string[],
  dataset: PopulationDataset,
  language: Language,
  label: string
): string | undefined {
  if (ids.length === 0) return undefined
  const names = ids
    .map(
      (id) =>
        dataset.attributes.find((attribute) => attribute.id === id)?.label[
          language
        ]
    )
    .filter(
      (name): name is string => typeof name === "string" && name.length > 0
    )
  if (names.length === 0) return undefined
  return `${label} ${names.join(", ")}`
}

function CountryDatasetGate(props: {
  countryCode: string
  countryName: { en: string; tr: string }
  onResetToCountryStep: () => void
}) {
  const { t } = useI18n()
  const [dataset, setDataset] = useState<PopulationDataset | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadDatasetForCountry(props.countryCode)
      .then((loaded) => {
        if (!cancelled) setDataset(loaded)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [props.countryCode])

  if (failed) {
    return (
      <WizardShell
        sideRail={<div />}
        center={
          <div className={PANEL_FRAME_CLASS}>
            <div className={`${PANEL_INNER_CLASS} gap-3 p-4`}>
              <p className="text-sm text-muted-foreground">
                {t.datasetLoadError}
              </p>
              <Button variant="outline" onClick={props.onResetToCountryStep}>
                {t.backButton}
              </Button>
            </div>
          </div>
        }
      />
    )
  }

  if (!dataset) {
    return (
      <WizardShell
        sideRail={<div />}
        center={
          <div className={PANEL_FRAME_CLASS}>
            <div className={PANEL_INNER_CLASS}>
              <p className="p-4 text-sm text-muted-foreground">
                {t.loadingCountry}
              </p>
            </div>
          </div>
        }
      />
    )
  }

  return (
    <CountryWizardFlow
      dataset={dataset}
      countryName={props.countryName}
      onResetToCountryStep={props.onResetToCountryStep}
    />
  )
}

function CountrySelectionStep(props: {
  initialCountryCode: string
  onContinue: (countryCode: string) => void
}) {
  const { t, language } = useI18n()
  const [countryCode, setCountryCode] = useState(props.initialCountryCode)

  return (
    <div className={PANEL_FRAME_CLASS}>
      <div className={PANEL_INNER_CLASS}>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
          <h2 className="font-heading text-lg leading-snug font-semibold tracking-tight text-balance">
            {t.countryStepTitle}
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">
            {t.countryStepBody}
          </p>
          <SearchableSelect
            value={countryCode}
            placeholder={t.selectPrompt}
            emptyText={t.noSearchResult}
            options={countryCatalog.map((country) => ({
              id: country.code,
              label: country.label[language],
            }))}
            onSelect={(value) => {
              setCountryCode(value)
            }}
          />
        </div>
        <div className="shrink-0 border-t border-border/60 bg-card/80 px-4 py-3 backdrop-blur-sm">
          <Button onClick={() => props.onContinue(countryCode)}>
            {t.continueButton}
          </Button>
        </div>
      </div>
    </div>
  )
}

function CountryWizardFlow(props: {
  dataset: PopulationDataset
  countryName: { en: string; tr: string }
  onResetToCountryStep: () => void
}) {
  const { t, language } = useI18n()
  const reduced = useReducedMotion()
  const wizard = useWizardState(props.dataset)
  const [restartOpen, setRestartOpen] = useState(false)
  const [shareCopied, setShareCopied] = useState(false)
  const currentAnswer = wizard.answers[wizard.currentAttribute.id] ?? ""
  const offeredValues = offeredAttributeValues(
    wizard.currentAttribute,
    wizard.answers
  )
  const estimate = estimateHowManyLikeMe(props.dataset, wizard.answers)
  const countryName = props.countryName[language]
  const excludedNote = excludedNoteFor(
    estimate.excludedAttributeIds,
    props.dataset,
    language,
    t.syntheticExcludedNote
  )
  const assumptions = fillTemplate(t.assumptionsBody, {
    country: countryName,
    year: props.dataset.asOfYear,
    alpha: formatAlpha(props.dataset.alpha, language),
  })
  const stepVariants = fadeSlideVariants(reduced ?? undefined)
  const transition = springSoft(reduced ?? undefined)

  const confirmRestart = () => {
    setRestartOpen(false)
    wizard.restart()
    props.onResetToCountryStep()
  }

  const omittedSensitiveLabels = props.dataset.attributes
    .filter(
      (attribute) =>
        attribute.sensitive === true &&
        typeof wizard.answers[attribute.id] === "string"
    )
    .map((attribute) => attribute.label[language])
  const shareOmitsSensitive =
    omittedSensitiveLabels.length > 0
      ? fillTemplate(t.shareOmitsSensitive, {
          traits: omittedSensitiveLabels.join(", "),
        })
      : null

  const copyShareLink = () => {
    const url = publishShareUrl(props.dataset, wizard.answers)
    setShareCopied(false)
    const done = () => setShareCopied(true)
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(done).catch(done)
      return
    }
    done()
  }

  const trailCommon = {
    dataset: props.dataset,
    answers: wizard.answers,
    stepIndex: wizard.stepIndex,
    isComplete: wizard.isComplete,
    language,
    t,
  }

  const trail = <WizardAnswerTrail {...trailCommon} />
  const resultTrail = <WizardAnswerTrail {...trailCommon} embedded />

  const live = (
    <LiveEstimateSidebar
      result={estimate}
      language={language}
      t={t}
      countryName={countryName}
      asOfYear={props.dataset.asOfYear}
      population={props.dataset.worldPopulation}
      excludedNote={excludedNote}
    />
  )

  const sideRail = (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-2 lg:gap-4">
      <div className="flex min-h-0 shrink-0 flex-col lg:min-h-0 lg:flex-1">
        {live}
      </div>
      <div className="hidden min-h-0 flex-[2] flex-col lg:flex">{trail}</div>
    </div>
  )

  const restartDialog = (
    <Dialog open={restartOpen} onOpenChange={setRestartOpen}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t.restartConfirmTitle}</DialogTitle>
          <DialogDescription>{t.restartConfirmBody}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setRestartOpen(false)}>
            {t.restartCancel}
          </Button>
          <Button onClick={confirmRestart}>{t.restartConfirmAction}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  if (wizard.isComplete) {
    return (
      <>
        <WizardShell
          sideRail={sideRail}
          center={
            <div className={PANEL_FRAME_CLASS}>
              <div className={PANEL_INNER_CLASS}>
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key="complete"
                      initial={reduced ? false : "initial"}
                      animate="animate"
                      exit="exit"
                      variants={stepVariants}
                      transition={transition}
                      className="space-y-4"
                    >
                      <EstimateCard
                        result={estimate}
                        countryName={countryName}
                        asOfYear={props.dataset.asOfYear}
                        population={props.dataset.worldPopulation}
                        excludedNote={excludedNote}
                      />
                      {resultTrail}
                      <Card>
                        <CardHeader>
                          <CardTitle>{t.assumptionsTitle}</CardTitle>
                          <CardDescription>{assumptions}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {estimate.notes
                            .filter(
                              (note) =>
                                note !== ESTIMATE_NOTE_BASELINE ||
                                estimate.excludedAttributeIds.length === 0
                            )
                            .map((note) => (
                              <p
                                key={note}
                                className="text-xs text-muted-foreground"
                              >
                                {formatEstimateNote(note, t, {
                                  country: countryName,
                                })}
                              </p>
                            ))}
                        </CardContent>
                      </Card>
                    </motion.div>
                  </AnimatePresence>
                </div>
                <div className="shrink-0 border-t border-border/60 bg-card/80 px-4 py-3 backdrop-blur-sm">
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={wizard.goBack}>
                      {t.backButton}
                    </Button>
                    <Button variant="outline" onClick={copyShareLink}>
                      {shareCopied ? t.shareCopied : t.shareButton}
                    </Button>
                    <Button onClick={() => setRestartOpen(true)}>
                      {t.restartButton}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-pretty text-muted-foreground">
                    {t.shareNote}
                  </p>
                  {shareOmitsSensitive ? (
                    <p className="mt-1 text-xs text-pretty text-muted-foreground">
                      {shareOmitsSensitive}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          }
        />
        {restartDialog}
      </>
    )
  }

  return (
    <>
      <WizardShell
        sideRail={sideRail}
        center={
          <div className={PANEL_FRAME_CLASS}>
            <div className={PANEL_INNER_CLASS}>
              <div className="shrink-0 space-y-3 border-b border-border/60 bg-gradient-to-br from-primary/[0.06] to-transparent p-4">
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span className="font-medium tracking-wide">
                    {t.stepLabel} {wizard.stepNumber} {t.ofLabel}{" "}
                    {wizard.stepCount}
                  </span>
                  <span className="font-mono tabular-nums">
                    {wizard.progress.toFixed(0)}%
                  </span>
                </div>
                <Progress value={wizard.progress} />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={wizard.currentAttribute.id}
                    initial={reduced ? false : "initial"}
                    animate="animate"
                    exit="exit"
                    variants={stepVariants}
                    transition={transition}
                    className="space-y-5"
                  >
                    <FocusedQuestionTitle>
                      {wizard.currentAttribute.label[language]}
                    </FocusedQuestionTitle>
                    <p className="text-sm text-pretty text-muted-foreground">
                      {wizard.currentAttribute.description?.[language] ??
                        t.selectPrompt}
                    </p>
                    {isSyntheticAttribute(wizard.currentAttribute.id) ? (
                      <p className="text-sm text-pretty text-muted-foreground">
                        {t.syntheticTraitNote}
                      </p>
                    ) : null}
                    {wizard.currentAttribute.source ? (
                      <p className="text-xs text-pretty text-muted-foreground">
                        {t.sourceLabel}: {wizard.currentAttribute.source}
                        {typeof wizard.currentAttribute.year === "number"
                          ? ` · ${t.yearLabel} ${wizard.currentAttribute.year}`
                          : ""}
                      </p>
                    ) : null}
                    {wizard.currentAttribute.ui === "searchable_select" ? (
                      <SearchableSelect
                        value={currentAnswer}
                        placeholder={t.selectPrompt}
                        emptyText={t.noSearchResult}
                        options={offeredValues.map((value) => ({
                          id: value.id,
                          label: value.label[language],
                        }))}
                        onSelect={(valueId) => {
                          wizard.selectValue(
                            wizard.currentAttribute.id,
                            valueId
                          )
                          wizard.goNext()
                        }}
                      />
                    ) : (
                      <RadioGroup
                        className="gap-2.5"
                        value={currentAnswer}
                        onValueChange={(value) => {
                          wizard.selectValue(wizard.currentAttribute.id, value)
                          wizard.goNext()
                        }}
                      >
                        {offeredValues.map((value) => {
                          const selected = currentAnswer === value.id
                          return (
                            <WizardOptionCard
                              key={value.id}
                              selected={selected}
                              label={value.label[language]}
                              onActivateSelected={() => {
                                if (selected) {
                                  wizard.goNext()
                                }
                              }}
                            >
                              <RadioGroupItem value={value.id} id={value.id} />
                            </WizardOptionCard>
                          )
                        })}
                      </RadioGroup>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="shrink-0 border-t border-border/60 bg-card/80 px-4 py-3 backdrop-blur-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (wizard.stepIndex === 0) {
                        props.onResetToCountryStep()
                        return
                      }
                      wizard.goBack()
                    }}
                  >
                    {t.backButton}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      wizard.skipCurrent()
                      wizard.goNext()
                    }}
                  >
                    {t.skipButton}
                  </Button>
                  <Button onClick={wizard.finish}>{t.finishButton}</Button>
                  <Button
                    variant="outline"
                    onClick={() => setRestartOpen(true)}
                  >
                    {t.restartButton}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        }
      />
      {restartDialog}
    </>
  )
}
