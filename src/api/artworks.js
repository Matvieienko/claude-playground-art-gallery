// Proxied to the Cleveland Museum of Art API, see vite.config.js.
const API_URL = '/api/artworks'
const FIELDS = 'id,title,creators,creation_date,images'
const DETAIL_FIELDS = 'id,title,title_in_original_language,technique,measurements,description,images'
const TIMEOUT_MS = 15_000
const MAX_CONCURRENT_REQUESTS = 5
const MAX_SEARCH_RESULTS = 20
const SEARCH_PAGE_SIZE = 1000 // the most the API returns at once
const UNEXPECTED_RESPONSE = 'The museum service sent an unexpected response.'
// Letters that Unicode normalization does not split into a base letter and an accent.
const PLAIN_LETTERS = { ø: 'o', ł: 'l', æ: 'ae', ß: 'ss' }

/**
 * Loads the given artworks in the order of `ids`.
 * The API has no lookup by a list of ids, so each artwork is a separate request.
 * The timeout covers the whole load. Artworks that failed or did not arrive in
 * time are left out, and `incomplete` is then true.
 * If nothing was loaded, throws an Error whose message can be shown to the user.
 *
 * @returns {Promise<{ artworks: object[], incomplete: boolean }>}
 */
export function fetchArtworks(ids, signal) {
  return withTimeout(signal, (loadSignal) => loadArtworks(ids, loadSignal))
}

/**
 * Searches the museum's CC0 paintings that have an image. A painting matches
 * when its title or its artist names contain every word of the query. Case and
 * accents are ignored.
 * Returns the first results and the total number of matches.
 * Throws an Error whose message can be shown to the user.
 *
 * @returns {Promise<{ artworks: object[], total: number }>}
 */
export async function searchArtworks(query, signal) {
  const words = toWords(query)
  if (words.length === 0) return { artworks: [], total: 0 }

  // The API filters are too loose: `title` also covers alternate titles, and
  // `artists` is fuzzy ("Gogh" finds every "van"). So they only supply
  // candidates, and all of these are checked here before they are counted.
  const candidates = await withTimeout(signal, (loadSignal) =>
    Promise.all([
      fetchCandidates('title', query, loadSignal),
      fetchCandidates('artists', query, loadSignal),
    ]),
  )
  const matches = new Map()
  for (const item of candidates.flat()) {
    if (item?.id && matchesWords(item, words)) matches.set(item.id, item)
  }
  return {
    artworks: [...matches.values()].slice(0, MAX_SEARCH_RESULTS).map(toArtwork),
    total: matches.size,
  }
}

/**
 * Loads the details of one artwork that the cards do not show.
 * Missing values are null, or empty arrays for the lists.
 * Throws an Error whose message can be shown to the user.
 *
 * @returns {Promise<{
 *   originalTitle: string | null,
 *   technique: string | null,
 *   dimensions: string[],
 *   description: string[],
 *   largeImageUrl: string | null,
 * }>}
 */
export async function fetchArtworkDetails(id, signal) {
  const body = await withTimeout(signal, (loadSignal) =>
    requestJson(`${API_URL}/${id}?fields=${DETAIL_FIELDS}`, loadSignal),
  )
  if (!body?.data?.id) throw new Error(UNEXPECTED_RESPONSE)
  return toDetails(body.data)
}

// Loads every painting that the API finds with the given filter.
async function fetchCandidates(filter, query, signal) {
  const first = await fetchCandidatePage(filter, query, 0, signal)
  const otherPages = []
  for (let skip = SEARCH_PAGE_SIZE; skip < first.total; skip += SEARCH_PAGE_SIZE) {
    otherPages.push(fetchCandidatePage(filter, query, skip, signal))
  }
  const others = await Promise.all(otherPages)
  return [first, ...others].flatMap((page) => page.items)
}

async function fetchCandidatePage(filter, query, skip, signal) {
  const params = new URLSearchParams({
    [filter]: query,
    type: 'Painting',
    cc0: '',
    has_image: '1',
    limit: SEARCH_PAGE_SIZE,
    skip,
    fields: FIELDS,
  })
  const body = await requestJson(`${API_URL}/?${params}`, signal)
  const total = body?.info?.total
  if (!Array.isArray(body?.data) || !Number.isInteger(total)) {
    throw new Error(UNEXPECTED_RESPONSE)
  }
  return { items: body.data, total }
}

function matchesWords(item, words) {
  return [textOr(item.title, ''), artistNames(item.creators)].some((text) => {
    // Both forms: "OKeeffe" finds "O'Keeffe", and "Sharkey" still finds "Sharkey's".
    const textWords = new Set([...toWords(text), ...toWords(text.replace(/['‘’]/g, ''))])
    return words.every((word) => textWords.has(word))
  })
}

// "Saint-Rémy" -> ["saint", "remy"], "Købke" -> ["kobke"]
function toWords(text) {
  const plain = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[øłæß]/g, (letter) => PLAIN_LETTERS[letter])
  return plain.match(/[\p{L}\p{N}]+/gu) ?? []
}

// Runs `load` with a signal that aborts when the caller aborts or on timeout.
async function withTimeout(signal, load) {
  // One controller for both reasons to stop: AbortSignal.any is missing in some
  // browsers that the build targets.
  const controller = new AbortController()
  const cancel = () => controller.abort()
  if (signal.aborted) cancel()
  signal.addEventListener('abort', cancel)

  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    cancel()
  }, TIMEOUT_MS)

  try {
    const result = await load(controller.signal)
    signal.throwIfAborted()
    return result
  } catch (error) {
    signal.throwIfAborted()
    if (timedOut) {
      throw new Error('The museum service took too long to respond.', { cause: error })
    }
    throw error
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

async function loadArtworks(ids, signal) {
  const results = new Array(ids.length).fill(null)
  let nextIndex = 0
  let firstError = null

  async function loadNext() {
    while (nextIndex < ids.length && !signal.aborted) {
      const index = nextIndex++
      try {
        results[index] = await fetchArtwork(ids[index], signal)
      } catch (error) {
        firstError ??= error
      }
    }
  }

  await Promise.all(Array.from({ length: MAX_CONCURRENT_REQUESTS }, loadNext))

  const artworks = results.filter(Boolean)
  if (artworks.length === 0) throw firstError
  return { artworks, incomplete: artworks.length < ids.length }
}

async function fetchArtwork(id, signal) {
  const body = await requestJson(`${API_URL}/${id}?fields=${FIELDS}`, signal)
  if (!body?.data?.id) throw new Error(UNEXPECTED_RESPONSE)
  return toArtwork(body.data)
}

// Only a TypeError from fetch or from reading the body means a network failure.
// Data is processed elsewhere so that its errors are not reported as such.
async function requestJson(url, signal) {
  try {
    const response = await fetch(url, { signal })
    if (!response.ok) {
      throw new Error(`The museum service returned an error (${response.status}).`)
    }
    return await response.json()
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        'We could not reach the museum service. Check your internet connection.',
        { cause: error },
      )
    }
    if (error instanceof SyntaxError) {
      throw new Error(UNEXPECTED_RESPONSE, { cause: error })
    }
    throw error
  }
}

function toArtwork(item) {
  const title = textOr(item.title, 'Untitled')
  return {
    id: item.id,
    title,
    artist: artistNames(item.creators) || 'Unknown artist',
    date: textOr(item.creation_date, 'Date unknown'),
    imageUrl: textOr(item.images?.web?.url, null),
    // The API sends the size as strings. Without it the page still works, but
    // cannot reserve the place of an image before it loads.
    imageWidth: Number(item.images?.web?.width) || undefined,
    imageHeight: Number(item.images?.web?.height) || undefined,
    imageAlt: title,
  }
}

function toDetails(item) {
  const originalTitle = textOr(item.title_in_original_language, null)
  return {
    originalTitle: originalTitle === item.title ? null : originalTitle,
    technique: textOr(item.technique, null),
    dimensions: textOr(item.measurements, '')
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean),
    description: htmlToParagraphs(textOr(item.description, '')),
    largeImageUrl: textOr(item.images?.print?.url, null),
  }
}

// Descriptions contain tags such as <em> and <br>. Two line breaks start a new
// paragraph, a single one can be in the middle of a sentence.
function htmlToParagraphs(html) {
  const marked = html
    .replace(/(?:<br\s*\/?>\s*){2,}|<\/?p\b[^>]*>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, ' ')
  const text = new DOMParser().parseFromString(marked, 'text/html').body.textContent
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

function textOr(value, fallback) {
  return typeof value === 'string' && value.trim() ? value : fallback
}

// "Claude Monet (French, 1840–1926)" -> "Claude Monet"
function artistNames(creators) {
  if (!Array.isArray(creators)) return ''
  return creators
    .map((creator) => textOr(creator?.description, '').replace(/\s*\([^()]*\)$/, ''))
    .filter(Boolean)
    .join(', ')
}
