import translations from '../data/translations.uk.json'

/**
 * Returns the Ukrainian translation of an artwork field, or null if there is none.
 *
 * This is the only module that knows where translations come from. It is async
 * and callers pass the source `text`, so a dynamic translator can be added here
 * as a fallback without changing them.
 *
 * @param {{ id: number, field: string, text: string }} request
 * @returns {Promise<string | null>}
 */
export async function translate({ id, field }) {
  return translations[id]?.[field] ?? null
}
