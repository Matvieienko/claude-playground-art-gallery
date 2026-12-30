import { useEffect, useState } from 'react'

/**
 * Appears after one screen of scrolling. It only scrolls the page. The button
 * then disappears, so the focus moves to the element of `focusRef`.
 */
export default function BackToTop({ focusRef }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const update = () => setVisible(window.scrollY > window.innerHeight)
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  function goToTop() {
    focusRef.current.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }

  if (!visible) return null

  return (
    <button
      className="back-to-top"
      type="button"
      aria-label="Back to top"
      title="Back to top"
      onClick={goToTop}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
    </button>
  )
}
