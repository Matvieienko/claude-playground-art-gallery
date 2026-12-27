import { useEffect, useState } from 'react'
import { fetchArtworks } from './api/artworks.js'
import ArtworkCard from './components/ArtworkCard.jsx'
import { ARTWORK_IDS } from './data/artworkIds.js'
import { translate } from './i18n/translate.js'

const LOADING = { status: 'loading' }

async function loadGallery(signal) {
  const { artworks, incomplete } = await fetchArtworks(ARTWORK_IDS, signal)
  const translated = await Promise.all(
    artworks.map(async (artwork) => ({
      ...artwork,
      titleUk: await translate({ id: artwork.id, field: 'title', text: artwork.title }),
    })),
  )
  return { artworks: translated, incomplete }
}

export default function App() {
  const [gallery, setGallery] = useState(LOADING)
  const [attempt, setAttempt] = useState(0)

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

  function retry() {
    setGallery(LOADING)
    setAttempt((n) => n + 1)
  }

  return (
    <>
      <header className="header">
        <h1 className="header__title">Art Gallery</h1>
        <p className="header__subtitle">
          Paintings from the Cleveland Museum of Art
        </p>
      </header>
      <main className="main">
        {gallery.status === 'loading' && (
          <div className="status" role="status">
            <span className="spinner" aria-hidden="true" />
            <p>Loading artworks…</p>
          </div>
        )}
        {gallery.status === 'error' && (
          <div className="status" role="alert">
            <h2 className="status__title">Artworks could not be loaded</h2>
            <p>{gallery.message}</p>
            <button className="button" type="button" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {gallery.status === 'ready' && gallery.incomplete && (
          <p className="notice" role="status">
            Some artworks could not be loaded
          </p>
        )}
        {gallery.status === 'ready' && (
          <ul className="grid">
            {gallery.artworks.map((artwork) => (
              <li key={artwork.id}>
                <ArtworkCard artwork={artwork} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
