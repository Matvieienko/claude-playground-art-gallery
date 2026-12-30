// Opens a new tab, because leaving the page would lose the loaded catalogue.
export default function ExternalLink({ href, children }) {
  return (
    <a className="link" href={href} target="_blank" rel="noopener">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  )
}
