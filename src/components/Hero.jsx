import { useState } from 'react'

/**
 * The banner above the catalogue. `artwork` is null while the catalogue loads
 * (`loading` is true) and when the painting is not available. Without an image
 * the caption stays: its button must exist for the dialog to return the focus.
 */
export default function Hero({ artwork, loading, onOpen }) {
  const [imageFailed, setImageFailed] = useState(false)
  const showImage = artwork?.imageUrl && !imageFailed

  return (
    <section className="hero">
      <p className="hero__lead">Paintings from the Cleveland Museum of Art</p>
      {loading && <div className="hero__placeholder" aria-hidden="true" />}
      {artwork && (
        <figure className="hero__figure">
          {showImage && (
            <img
              className="hero__image"
              src={artwork.imageUrl}
              width={artwork.imageWidth}
              height={artwork.imageHeight}
              alt={artwork.imageAlt}
              onError={() => setImageFailed(true)}
            />
          )}
          <figcaption className="hero__caption">
            <p className="hero__title">
              <button
                className="hero__open"
                type="button"
                aria-haspopup="dialog"
                onClick={() => onOpen(artwork)}
              >
                {artwork.title}
              </button>
            </p>
            {artwork.titleUk && (
              <p className="hero__translation" lang="uk">
                {artwork.titleUk}
              </p>
            )}
            <p className="hero__credit">
              {artwork.artist}, {artwork.date}
            </p>
          </figcaption>
        </figure>
      )}
    </section>
  )
}
