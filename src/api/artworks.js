const API_URL = 'https://openaccess-api.clevelandart.org/api/artworks'
const FIELDS = 'id,title,creators,creation_date,images'
const TIMEOUT_MS = 15_000
const MAX_CONCURRENT_REQUESTS = 5
const UNEXPECTED_RESPONSE = 'The museum service sent an unexpected response.'

/**
 * Loads the given artworks in the order of `ids`.
 * The API has no lookup by a list of ids, so each artwork is a separate request.
 * The timeout covers the whole load. Artworks that failed or did not arrive in
 * time are left out, and `incomplete` is then true.
 * If nothing was loaded, throws an Error whose message can be shown to the user.
 *
 * @returns {Promise<{ artworks: object[], incomplete: boolean }>}
 */
export async function fetchArtworks(ids, signal) {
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

  const results = new Array(ids.length).fill(null)
  let nextIndex = 0
  let firstError = null

  async function loadNext() {
    while (nextIndex < ids.length && !controller.signal.aborted) {
      const index = nextIndex++
      try {
        results[index] = await fetchArtwork(ids[index], controller.signal)
      } catch (error) {
        firstError ??= error
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: MAX_CONCURRENT_REQUESTS }, loadNext))
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
  signal.throwIfAborted()

  const artworks = results.filter(Boolean)
  if (artworks.length === 0) {
    if (timedOut) {
      throw new Error('The museum service took too long to respond.', { cause: firstError })
    }
    throw firstError
  }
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
    imageAlt: title,
  }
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
