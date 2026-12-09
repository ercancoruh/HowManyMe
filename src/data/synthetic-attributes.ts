import rawQuestionsManifest from "@/data/questions.manifest.json"

/** Same global vector in every country. These traits are shown and left out of the count. */
export const syntheticAttributeIds = new Set(rawQuestionsManifest.syntheticAttributeIds)

export function isSyntheticAttribute(id: string): boolean {
  return syntheticAttributeIds.has(id)
}
