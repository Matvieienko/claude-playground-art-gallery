import { useState } from 'react'

export default function ArtworkCard({ artwork, onOpen }) {
  const [imageFailed, setImageFailed] = useState(false)
  const showImage = artwork.imageUrl && !imageFailed

  return (
    <article className="card">
      <div className="card__frame">
        {showImage ? (
          <img
            className="card__image"
            src={artwork.imageUrl}
            width={artwork.imageWidth}
            height={artwork.imageHeight}
            alt={artwork.imageAlt}
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <p className="card__no-image">Image unavailable</p>
        )}
      </div>
      <h2 className="card__title">
        <button
          className="card__open"
          type="button"
          aria-haspopup="dialog"
          onClick={() => onOpen(artwork)}
        >
          {artwork.title}
        </button>
      </h2>
      {artwork.titleUk && (
        <p className="card__translation" lang="uk">
          {artwork.titleUk}
        </p>
      )}
      <p className="card__artist">{artwork.artist}</p>
      <p className="card__date">{artwork.date}</p>
    </article>
  )
}
