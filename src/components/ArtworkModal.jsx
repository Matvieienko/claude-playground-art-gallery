import { useEffect, useId, useRef, useState } from 'react'
import { fetchArtworkDetails } from '../api/artworks.js'
import { translate } from '../i18n/translate.js'

const LOADING = { status: 'loading' }

async function loadDetails(id, signal) {
  const details = await fetchArtworkDetails(id, signal)
  const translation = await translate({
    id,
    field: 'description',
    text: details.description.join('\n\n'),
  })
  return { ...details, descriptionUk: translation ? translation.split('\n\n') : [] }
}

/**
 * Shows an artwork in a modal dialog. The data of its card is shown at once,
 * the rest is loaded. Every way to close goes through the `close` event of the
 * dialog, so that the browser returns the focus to the card first.
 */
export default function ArtworkModal({ artwork, onClose }) {
  const dialogRef = useRef(null)
  const pressedOutside = useRef(false)
  const titleId = useId()
  const [details, setDetails] = useState(LOADING)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()

    // Stop the page from scrolling, and fill the place of its scrollbar so that
    // the page does not shift.
    const page = document.documentElement
    const scrollbarWidth = window.innerWidth - page.clientWidth
    page.style.overflow = 'hidden'
    page.style.paddingRight = `${scrollbarWidth}px`
    return () => {
      page.style.overflow = ''
      page.style.paddingRight = ''
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadDetails(artwork.id, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setDetails({ status: 'ready', ...result })
      },
      (error) => {
        if (!controller.signal.aborted) {
          setDetails({ status: 'error', message: error.message })
        }
      },
    )
    return () => controller.abort()
  }, [artwork.id, attempt])

  function retry() {
    setDetails(LOADING)
    setAttempt((n) => n + 1)
  }

  // The content covers the whole dialog, so only the backdrop has the dialog
  // itself as the target. The press is checked too: a text selection can start
  // inside the dialog and end outside.
  function handleMouseDown(event) {
    pressedOutside.current = event.target === dialogRef.current
  }

  function handleClick(event) {
    if (pressedOutside.current && event.target === dialogRef.current) {
      dialogRef.current.close()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby={titleId}
      onClose={onClose}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
    >
      <div className="modal__content">
        <div className="modal__bar">
          <button
            className="modal__close"
            type="button"
            aria-label="Close"
            title="Close"
            onClick={() => dialogRef.current.close()}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="modal__frame">
          <ModalImage
            url={artwork.imageUrl}
            largeUrl={details.largeImageUrl}
            detailsLoading={details.status === 'loading'}
            alt={artwork.imageAlt}
          />
        </div>
        {/* On wide screens only this part scrolls, and it has nothing to focus.
            Not every browser lets the keyboard reach it without tabIndex. */}
        <div className="modal__body" role="region" aria-labelledby={titleId} tabIndex={0}>
          <h2 className="modal__title" id={titleId}>
            {artwork.title}
          </h2>
          {artwork.titleUk && (
            <p className="modal__translation" lang="uk">
              {artwork.titleUk}
            </p>
          )}
          <p className="modal__artist">{artwork.artist}</p>
          <p className="modal__date">{artwork.date}</p>
          {details.status === 'loading' && (
            <div className="modal__status" role="status">
              <span className="spinner" aria-hidden="true" />
              <p>Loading details…</p>
            </div>
          )}
          {details.status === 'error' && (
            <div className="modal__status" role="alert">
              <p>Details could not be loaded. {details.message}</p>
              <button className="button" type="button" onClick={retry}>
                Try again
              </button>
            </div>
          )}
          {details.status === 'ready' && <Details details={details} />}
        </div>
      </div>
    </dialog>
  )
}

function Details({ details }) {
  const { originalTitle, technique, dimensions, description, descriptionUk } = details
  const hasFacts = originalTitle || technique || dimensions.length > 0

  return (
    <>
      {hasFacts && (
        <dl className="modal__facts">
          {originalTitle && (
            <div>
              <dt>Original title</dt>
              <dd>{originalTitle}</dd>
            </div>
          )}
          {technique && (
            <div>
              <dt>Technique</dt>
              <dd>{technique}</dd>
            </div>
          )}
          {dimensions.length > 0 && (
            <div>
              <dt>Dimensions</dt>
              {dimensions.map((dimension, index) => (
                <dd key={index}>{dimension}</dd>
              ))}
            </div>
          )}
        </dl>
      )}
      {description.length > 0 && <Description paragraphs={description} lang="en" />}
      {descriptionUk.length > 0 && <Description paragraphs={descriptionUk} lang="uk" />}
    </>
  )
}

function Description({ paragraphs, lang }) {
  return (
    <div className="modal__description" lang={lang}>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  )
}

// Shows the image of the card until the large one is ready to replace it.
// The address of the large image comes with the details.
function ModalImage({ url, largeUrl, detailsLoading, alt }) {
  const [failed, setFailed] = useState(false)
  const [largeStatus, setLargeStatus] = useState('loading')

  useEffect(() => {
    if (!largeUrl) return
    let cancelled = false
    const image = new Image()
    image.src = largeUrl
    image.decode().then(
      () => {
        if (!cancelled) setLargeStatus('ready')
      },
      () => {
        if (!cancelled) setLargeStatus('failed')
      },
    )
    return () => {
      cancelled = true
      image.src = '' // stops the download
    }
  }, [largeUrl])

  if (largeUrl && largeStatus === 'ready') {
    return <img className="modal__image" src={largeUrl} alt={alt} />
  }
  if (url && !failed) {
    return (
      <img className="modal__image" src={url} alt={alt} onError={() => setFailed(true)} />
    )
  }
  if (detailsLoading || (largeUrl && largeStatus === 'loading')) {
    return (
      <div className="modal__image-status" role="status">
        <span className="spinner" aria-hidden="true" />
        <p>Loading image…</p>
      </div>
    )
  }
  return <p className="card__no-image">Image unavailable</p>
}
