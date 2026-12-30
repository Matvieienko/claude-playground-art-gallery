// Proxied to the Cleveland Museum of Art API, see vite.config.js.
const API_URL = '/api/artworks'
const FIELDS = 'id,title,creators,creation_date,images'
const DETAIL_FIELDS = 'id,title,title_in_original_language,technique,measurements,description,images'
const TIMEOUT_MS = 15_000
const MAX_CONCURRENT_REQUESTS = 5
const BATCH_SIZE = 20
// The API needs 20 seconds or more for 1000 paintings, but a few for 100.
const CANDIDATE_PAGE_SIZE = 100
// See nextSource.
const PAGE_SIZE_STEP = 10
const MAX_PASSES = 3
const UNEXPECTED_RESPONSE = 'The museum service sent an unexpected response.'
// Letters that Unicode normalization does not split into a base letter and an accent.
const PLAIN_LETTERS = { ø: 'o', ł: 'l', æ: 'ae', ß: 'ss' }

/**
 * Loads the given artworks in the order of `ids`.
 * The API has no lookup by a list of ids, so each artwork is a separate request.
 * The timeout covers the whole load. Artworks that failed or did not arrive in
 * time are left out, and `incomplete` is then true.
 * If nothing was loaded, throws an Error whose message can be shown to the user.
 * Pass `next` to fetchMoreArtworks to get other paintings.
 *
 * @returns {Promise<{ artworks: object[], incomplete: boolean, next: object }>}
 */
export async function fetchArtworks(ids, signal) {
  const result = await withTimeout(signal, (loadSignal) => loadArtworks(ids, loadSignal))
  return { ...result, next: startPosition([null], ids) }
}

/**
 * Loads the next batch of the museum's CC0 paintings that have an image, without
 * the ones given to fetchArtworks. See searchArtworks about the result and errors.
 *
 * @returns {Promise<{ artworks: object[], next: object | null, missing: boolean }>}
 */
export function fetchMoreArtworks(signal, position) {
  return loadBatch('', position, signal)
}

/**
 * Searches the museum's CC0 paintings that have an image. A painting matches
 * when its title or its artist names contain every word of the query. Case and
 * accents are ignored.
 * Returns one batch of results. `next` is null when there are no more results.
 * Otherwise pass it with the same query to get the next batch. It is never
 * changed, so a failed call can be repeated with the same value.
 * If only a part of a batch could be loaded, returns that part, and `next` then
 * repeats the failed requests. So a later batch can turn out to be empty.
 * `missing` is true when the last batch is returned, but the API did not give all
 * the paintings that it counted. Some results can then be absent.
 * If nothing was loaded, throws an Error whose message can be shown to the user.
 *
 * @returns {Promise<{ artworks: object[], next: object | null, missing: boolean }>}
 */
export async function searchArtworks(query, signal, position) {
  if (toWords(query).length === 0) return { artworks: [], next: null, missing: false }
  return loadBatch(query, position ?? startPosition(['title', 'artists']), signal)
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

// A position in a list of paintings: the API filters that still have pages to
// load, the matches that were found but not returned yet, the ids of all matches,
// and whether a filter ended without all of its paintings. The filter null
// stands for all paintings.
function startPosition(filters, seenIds = []) {
  return {
    sources: filters.map((filter) => ({ filter, pass: 0, skip: 0, ids: new Set() })),
    found: [],
    seenIds: new Set(seenIds),
    missing: false,
  }
}

async function loadBatch(query, position, signal) {
  const { sources, found, seenIds, missing } = await findMatches(query, position, signal)
  const waiting = found.slice(BATCH_SIZE)
  const hasMore = waiting.length > 0 || sources.length > 0
  return {
    artworks: found.slice(0, BATCH_SIZE).map(toArtwork),
    next: hasMore ? { sources, found: waiting, seenIds, missing } : null,
    missing: missing && !hasMore,
  }
}

// Loads pages of candidates until there is one match more than a batch needs,
// which shows that another batch exists, or until the API has no more pages.
// The API filters are too loose: `title` also covers alternate titles, and
// `artists` is fuzzy ("Gogh" finds every "van"). So they only supply
// candidates, and all of these are checked here before they are returned.
// When a page fails, the matches found so far are returned, if there are any.
async function findMatches(query, position, signal) {
  const words = toWords(query)
  let { sources, missing } = position
  const found = [...position.found]
  const seenIds = new Set(position.seenIds)

  while (found.length <= BATCH_SIZE && sources.length > 0) {
    const results = await Promise.allSettled(
      sources.map((source) => fetchCandidatePage(source, query, signal)),
    )
    signal.throwIfAborted()
    for (const item of results.flatMap(({ value }) => value?.items ?? [])) {
      if (item?.id && !seenIds.has(item.id) && matchesWords(item, words)) {
        seenIds.add(item.id)
        found.push(item)
      }
    }
    // A failed page stays in the list, so that the next call repeats it.
    const moved = sources
      .map((source, i) => (results[i].value ? nextSource(source, results[i].value) : source))
      .filter(Boolean)
    sources = moved.filter(({ pass }) => pass < MAX_PASSES)
    if (sources.length < moved.length) missing = true

    const failure = results.find(({ status }) => status === 'rejected')
    if (failure) {
      if (found.length === 0) throw failure.reason
      break
    }
  }
  return { sources, found, seenIds, missing }
}

// Returns the source moved to its next page, or null when it is complete. If some
// paintings are still missing after the last pass, `pass` is then MAX_PASSES.
// The API has no stable order: a painting can be on two pages, and another one
// then on none. If some are missing after the last page, the pages are loaded
// again in another size, because the API caches the answers to equal requests.
function nextSource({ filter, pass, skip, ids }, { items, total }) {
  const allIds = new Set(ids)
  for (const item of items) if (item?.id) allIds.add(item.id)
  if (allIds.size >= total) return null

  const nextSkip = skip + pageSize(pass)
  if (nextSkip < total) return { filter, pass, skip: nextSkip, ids: allIds }
  return { filter, pass: pass + 1, skip: 0, ids: allIds }
}

function pageSize(pass) {
  return CANDIDATE_PAGE_SIZE - pass * PAGE_SIZE_STEP
}

// Each page has its own timeout, because one search can need many pages.
async function fetchCandidatePage({ filter, pass, skip }, query, signal) {
  const params = new URLSearchParams({
    ...(filter && { [filter]: query }),
    type: 'Painting',
    cc0: '',
    has_image: '1',
    limit: pageSize(pass),
    skip,
    fields: FIELDS,
  })
  const body = await withTimeout(signal, (loadSignal) =>
    requestJson(`${API_URL}/?${params}`, loadSignal),
  )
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
