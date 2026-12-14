import rawQuestionsManifest from "@/data/questions.manifest.json"

/** Attribute ids that would stay visible and still be left out of the people count. */
export const syntheticAttributeIds = new Set<string>(
  rawQuestionsManifest.syntheticAttributeIds
)

export function isSyntheticAttribute(id: string): boolean {
  return syntheticAttributeIds.has(id)
}
