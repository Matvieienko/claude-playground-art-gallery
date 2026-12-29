import { useEffect, useState } from 'react'
import { fetchArtworks, searchArtworks } from './api/artworks.js'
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
  const { artworks, incomplete } = await fetchArtworks(ARTWORK_IDS, signal)
  return { artworks: await addTranslations(artworks), incomplete }
}

async function loadSearch(query, signal) {
  const { artworks, total } = await searchArtworks(query, signal)
  return { artworks: await addTranslations(artworks), total }
}

function addTranslations(artworks) {
  return Promise.all(
    artworks.map(async (artwork) => ({
      ...artwork,
      titleUk: await translate({ id: artwork.id, field: 'title', text: artwork.title }),
    })),
  )
}

function resultSummary({ artworks, total }) {
  if (total > artworks.length) return `Showing ${artworks.length} of ${total} artworks`
  return total === 1 ? '1 artwork' : `${total} artworks`
}

export default function App() {
  const [gallery, setGallery] = useState(LOADING)
  const [attempt, setAttempt] = useState(0)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState(LOADING)
  const [searchAttempt, setSearchAttempt] = useState(0)
  const [selected, setSelected] = useState(null)

  const query = searchText.trim()
  const isSearch = query !== ''
  const view = isSearch ? search : gallery
  const heroArtwork = gallery.artworks?.find(({ id }) => id === HERO_ARTWORK_ID) ?? null

  useEffect(() => {
    const controller = new AbortController()
    loadGallery(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setGallery({ status: 'ready', ...result })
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
    const timer = setTimeout(() => {
      loadSearch(query, controller.signal).then(
        (result) => {
          if (!controller.signal.aborted) setSearch({ status: 'ready', ...result })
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
        {isSearch && view.status === 'ready' && view.artworks.length === 0 && (
          <div className="status" role="status">
            <p>No artworks found</p>
          </div>
        )}
        {isSearch && view.status === 'ready' && view.artworks.length > 0 && (
          <p className="search-summary" role="status">
            {resultSummary(view)}
          </p>
        )}
        {view.status === 'ready' && view.artworks.length > 0 && (
          <ul className="grid">
            {view.artworks.map((artwork) => (
              <li key={artwork.id}>
                <ArtworkCard artwork={artwork} onOpen={setSelected} />
              </li>
            ))}
          </ul>
        )}
      </main>
      {selected && (
        <ArtworkModal artwork={selected} onClose={() => setSelected(null)} />
      )}
    </>
  )
}
