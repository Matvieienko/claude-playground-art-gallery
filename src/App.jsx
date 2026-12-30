import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { fetchArtworks, fetchMoreArtworks, searchArtworks } from './api/artworks.js'
import ArtworkCard from './components/ArtworkCard.jsx'
import ArtworkModal from './components/ArtworkModal.jsx'
import Hero from './components/Hero.jsx'
import SearchField from './components/SearchField.jsx'
import ThemeToggle from './components/ThemeToggle.jsx'
import { ARTWORK_IDS, HERO_ARTWORK_ID } from './data/artworkIds.js'
import { translate } from './i18n/translate.js'

const LOADING = { status: 'loading' }
const SEARCH_DELAY_MS = 400

async function loadGallery(signal) {
  const { artworks, incomplete, next } = await fetchArtworks(ARTWORK_IDS, signal)
  return { artworks: await addTranslations(artworks), incomplete, next }
}

async function loadMoreGallery(signal, position) {
  const { artworks, next, missing } = await fetchMoreArtworks(signal, position)
  return { artworks: await addTranslations(artworks), next, missing }
}

async function loadSearch(query, signal, position) {
  const { artworks, next, missing } = await searchArtworks(query, signal, position)
  return { artworks: await addTranslations(artworks), next, missing }
}

function addTranslations(artworks) {
  return Promise.all(
    artworks.map(async (artwork) => ({
      ...artwork,
      titleUk: await translate({ id: artwork.id, field: 'title', text: artwork.title }),
    })),
  )
}

// The state of a list after its first batch.
function readyState({ artworks, ...rest }) {
  return { status: 'ready', batches: [artworks], more: 'idle', ...rest }
}

// The total is known only when all results are loaded.
function resultSummary({ batches, next }) {
  const count = batches.flat().length
  if (next) return `Showing ${count} artworks`
  return count === 1 ? '1 artwork' : `${count} artworks`
}

export default function App() {
  const [gallery, setGallery] = useState(LOADING)
  const [attempt, setAttempt] = useState(0)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState(LOADING)
  const [searchAttempt, setSearchAttempt] = useState(0)
  const [selected, setSelected] = useState(null)
  const galleryController = useRef(null)
  const searchController = useRef(null)
  const moreButton = useRef(null)
  const lastGrid = useRef(null)

  const query = searchText.trim()
  const isSearch = query !== ''
  const view = isSearch ? search : gallery
  const batches = view.batches ?? []
  const isEmpty = batches.flat().length === 0
  const heroArtwork = gallery.batches?.[0].find(({ id }) => id === HERO_ARTWORK_ID) ?? null

  useEffect(() => {
    const controller = new AbortController()
    galleryController.current = controller
    loadGallery(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setGallery(readyState(result))
      },
      (error) => {
        if (!controller.signal.aborted) {
          setGallery({ status: 'error', message: error.message })
        }
      },
    )
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (!query) return
    const controller = new AbortController()
    searchController.current = controller
    const timer = setTimeout(() => {
      loadSearch(query, controller.signal).then(
        (result) => {
          if (!controller.signal.aborted) setSearch(readyState(result))
        },
        (error) => {
          if (!controller.signal.aborted) {
            setSearch({ status: 'error', message: error.message })
          }
        },
      )
    }, SEARCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, searchAttempt])

  function changeSearch(text) {
    setSearchText(text)
    // Hide the old results at once, before the delayed request starts.
    if (text.trim() !== query) setSearch(LOADING)
  }

  async function loadMore() {
    if (view.more === 'loading') return
    const setView = isSearch ? setSearch : setGallery
    // A new search aborts the signal of the previous one.
    const { signal } = (isSearch ? searchController : galleryController).current
    // The other list has another button, so its focus is left alone.
    const button = moreButton.current
    setView((current) => ({ ...current, more: 'loading' }))
    try {
      const { artworks, next, missing } = isSearch
        ? await loadSearch(query, signal, view.next)
        : await loadMoreGallery(signal, view.next)
      if (signal.aborted) return
      const hadFocus = document.activeElement === button
      const byKeyboard = hadFocus && button.matches(':focus-visible')
      flushSync(() =>
        setView((current) => ({
          ...current,
          // The last batch is empty when no other results were found.
          batches: artworks.length > 0 ? [...current.batches, artworks] : current.batches,
          next,
          missing,
          more: 'idle',
        })),
      )
      // The button is gone after the last batch, so its focus needs a new place.
      if (hadFocus && !next) {
        const cards = lastGrid.current.querySelectorAll('button')
        const target = artworks.length > 0 ? cards[0] : cards[cards.length - 1]
        target.focus({ preventScroll: !byKeyboard })
      }
    } catch (error) {
      if (signal.aborted) return
      setView((current) => ({ ...current, more: 'error', moreMessage: error.message }))
    }
  }

  function retry() {
    if (isSearch) {
      setSearch(LOADING)
      setSearchAttempt((n) => n + 1)
    } else {
      setGallery(LOADING)
      setAttempt((n) => n + 1)
    }
  }

  return (
    <>
      <header className="header">
        <h1 className="header__title">Art Gallery</h1>
        <ThemeToggle />
      </header>
      <main className="main">
        <Hero
          artwork={heroArtwork}
          loading={gallery.status === 'loading'}
          onOpen={setSelected}
        />
        <SearchField value={searchText} onChange={changeSearch} />
        {view.status === 'loading' && (
          <div className="status" role="status">
            <span className="spinner" aria-hidden="true" />
            <p>{isSearch ? 'Searching…' : 'Loading artworks…'}</p>
          </div>
        )}
        {view.status === 'error' && (
          <div className="status" role="alert">
            <h2 className="status__title">Artworks could not be loaded</h2>
            <p>{view.message}</p>
            <button className="button" type="button" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {view.status === 'ready' && view.incomplete && (
          <p className="notice" role="status">
            Some artworks could not be loaded
          </p>
        )}
        {isSearch && view.status === 'ready' && isEmpty && (
          <div className="status" role="status">
            <p>No artworks found</p>
          </div>
        )}
        {isSearch && view.status === 'ready' && !isEmpty && (
          <p className="search-summary" role="status">
            {resultSummary(view)}
          </p>
        )}
        {/* One grid for all batches would move the shown cards to other columns. */}
        {!isEmpty &&
          batches.map((artworks, index) => (
            <ul
              className="grid"
              key={index}
              ref={index === batches.length - 1 ? lastGrid : null}
            >
              {artworks.map((artwork) => (
                <li key={artwork.id}>
                  <ArtworkCard artwork={artwork} onOpen={setSelected} />
                </li>
              ))}
            </ul>
          ))}
        {/* At the end of the list, where the button was. */}
        {view.missing && (
          <p className="notice" role="status">
            Some artworks could not be loaded
          </p>
        )}
        {view.next && (
          <div className="more" key={isSearch ? 'search' : 'gallery'}>
            {view.more === 'error' && <p role="alert">{view.moreMessage}</p>}
            <button
              className="button"
              type="button"
              ref={moreButton}
              aria-disabled={view.more === 'loading'}
              onClick={loadMore}
            >
              {view.more === 'loading' && 'Loading…'}
              {view.more === 'error' && 'Try again'}
              {view.more === 'idle' && 'Load more'}
            </button>
          </div>
        )}
      </main>
      {selected && (
        <ArtworkModal artwork={selected} onClose={() => setSelected(null)} />
      )}
    </>
  )
}
