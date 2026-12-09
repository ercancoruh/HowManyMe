import rawQuestionsManifest from "@/data/questions.manifest.json"

/** Shown in the wizard and left out of the people count. Currently the phone operating-system share. */
export const syntheticAttributeIds = new Set(
  rawQuestionsManifest.syntheticAttributeIds
)

export function isSyntheticAttribute(id: string): boolean {
  return syntheticAttributeIds.has(id)
}
