import { fillTemplate } from "@/i18n/fill-template"
import type { Dictionary } from "@/i18n/types"

/** İç not sabitleri — UI’da `formatEstimateNote` ile çevrilir. */
export const ESTIMATE_NOTE_BASELINE = "__estimate.note.baseline__"
export const ESTIMATE_NOTE_EXTREMELY_RARE = "__estimate.note.extremely_rare__"

export function formatEstimateNote(
  note: string,
  t: Dictionary,
  scope: { country: string },
): string {
  if (note === ESTIMATE_NOTE_BASELINE) {
    return fillTemplate(t.estimateNoteBaseline, { country: scope.country })
  }
  if (note === ESTIMATE_NOTE_EXTREMELY_RARE) {
    return t.estimateNoteExtremelyRare
  }
  return note
}
