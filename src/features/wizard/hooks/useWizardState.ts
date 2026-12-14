import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import type { PopulationDataset } from "@/data/schema"
import type { UserAnswers } from "@/features/estimator/estimate"
import {
  applicableIndexes,
  nextStepIndex,
  withAnswer,
  withoutUnscoredAnswers,
} from "@/features/wizard/applicable-steps"
import {
  publishShareUrl,
  pushWizardHistory,
  replaceWizardHistory,
  resolveWizardInitialState,
  sealHistoryAnswers,
  shareHashMismatches,
  unsealHistoryAnswers,
  type WizardHistoryState,
} from "@/features/wizard/persist"

function clampStep(step: number, totalSteps: number): number {
  if (totalSteps <= 0) return 0
  return Math.min(Math.max(0, step), totalSteps - 1)
}

function historyState(
  dataset: PopulationDataset,
  stepIndex: number,
  isComplete: boolean,
  answers: UserAnswers
): WizardHistoryState {
  const sealed = sealHistoryAnswers(dataset, answers)
  return {
    stepIndex,
    isComplete,
    answers: sealed.answers,
    countryCode: dataset.countryCode,
    sessionToken: sealed.sessionToken,
  }
}

export function useWizardState(dataset: PopulationDataset) {
  const totalSteps = dataset.attributes.length
  const attributeIds = useMemo(
    () => dataset.attributes.map((attribute) => attribute.id),
    [dataset.attributes]
  )

  const [snapshot] = useState(() => resolveWizardInitialState(dataset))
  const [stepIndex, setStepIndex] = useState(snapshot.stepIndex)
  const [answers, setAnswers] = useState<UserAnswers>(snapshot.answers)
  const [isComplete, setIsComplete] = useState(snapshot.isComplete)
  const answersRef = useRef(snapshot.answers)
  const historySeeded = useRef(false)

  const remember = useCallback(
    (nextAnswers: UserAnswers) => {
      const clean = withoutUnscoredAnswers(dataset.attributes, nextAnswers)
      answersRef.current = clean
      setAnswers(clean)
    },
    [dataset.attributes]
  )

  useLayoutEffect(() => {
    if (typeof window === "undefined" || historySeeded.current) return
    historySeeded.current = true
    replaceWizardHistory(
      historyState(
        dataset,
        snapshot.stepIndex,
        snapshot.isComplete,
        snapshot.answers
      ),
      true
    )
    if (
      snapshot.isComplete &&
      shareHashMismatches(window.location.hash, snapshot.answers)
    ) {
      publishShareUrl(dataset, snapshot.answers)
    }
  }, [dataset, snapshot.answers, snapshot.isComplete, snapshot.stepIndex])

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const state = event.state as Partial<WizardHistoryState> | null
      if (
        !state ||
        typeof state.stepIndex !== "number" ||
        typeof state.isComplete !== "boolean"
      ) {
        return
      }
      const restored = withoutUnscoredAnswers(
        dataset.attributes,
        unsealHistoryAnswers(dataset, state)
      )
      answersRef.current = restored
      setAnswers(restored)
      setStepIndex(clampStep(state.stepIndex, totalSteps))
      setIsComplete(state.isComplete)
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [dataset, totalSteps])

  const applicable = useMemo(
    () => applicableIndexes(attributeIds, answers, dataset.attributes),
    [attributeIds, answers, dataset.attributes]
  )
  const position = applicable.indexOf(clampStep(stepIndex, totalSteps))
  const stepNumber = position >= 0 ? position + 1 : 1
  const stepCount = Math.max(applicable.length, 1)

  const currentAttribute = dataset.attributes[clampStep(stepIndex, totalSteps)]

  const progress = useMemo(() => {
    if (isComplete) return 100
    if (applicable.length === 0) return 0
    return (stepNumber / applicable.length) * 100
  }, [applicable.length, isComplete, stepNumber])

  const selectValue = useCallback(
    (attributeId: string, valueId: string) => {
      remember(
        withAnswer(attributeIds, answersRef.current, attributeId, valueId)
      )
    },
    [attributeIds, remember]
  )

  const skipCurrent = useCallback(() => {
    const id = attributeIds[clampStep(stepIndex, totalSteps)]
    if (!id) return
    const next = { ...answersRef.current }
    delete next[id]
    remember(withoutUnscoredAnswers(dataset.attributes, next))
  }, [attributeIds, dataset.attributes, remember, stepIndex, totalSteps])

  const goNext = useCallback(() => {
    if (totalSteps === 0) return
    const currentAnswers = answersRef.current
    const next = nextStepIndex(
      attributeIds,
      currentAnswers,
      stepIndex,
      dataset.attributes
    )
    if (next === null) {
      setIsComplete(true)
      pushWizardHistory(
        historyState(
          dataset,
          clampStep(stepIndex, totalSteps),
          true,
          currentAnswers
        )
      )
      return
    }
    setStepIndex(next)
    pushWizardHistory(historyState(dataset, next, false, currentAnswers))
  }, [attributeIds, dataset, stepIndex, totalSteps])

  const finish = useCallback(() => {
    if (totalSteps === 0) return
    const current = clampStep(stepIndex, totalSteps)
    setIsComplete(true)
    pushWizardHistory(historyState(dataset, current, true, answersRef.current))
  }, [dataset, stepIndex, totalSteps])

  const goBack = useCallback(() => {
    if (typeof window === "undefined") return
    if (stepIndex <= 0 && !isComplete) return
    window.history.back()
  }, [isComplete, stepIndex])

  const restart = useCallback(() => {
    remember({})
    setStepIndex(0)
    setIsComplete(false)
  }, [remember])

  return {
    stepIndex,
    stepNumber,
    stepCount,
    totalSteps,
    currentAttribute,
    answers,
    progress,
    isComplete,
    selectValue,
    skipCurrent,
    goNext,
    finish,
    goBack,
    restart,
  }
}
