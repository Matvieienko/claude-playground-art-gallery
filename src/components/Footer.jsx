import ExternalLink from './ExternalLink.jsx'

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <p>
          Independent educational project, not affiliated with or endorsed by the
          Cleveland Museum of Art.
        </p>
        <ul className="footer__links">
          <li>
            <ExternalLink href="https://www.clevelandart.org/home">
              Official museum website
            </ExternalLink>
          </li>
          <li>
            <ExternalLink href="https://en.wikipedia.org/wiki/Cleveland_Museum_of_Art">
              Wikipedia
            </ExternalLink>
          </li>
          <li>
            <ExternalLink href="https://www.clevelandart.org/open-access">
              Open Access
            </ExternalLink>
          </li>
          <li>
            <ExternalLink href="https://creativecommons.org/publicdomain/zero/1.0/">
              CC0
            </ExternalLink>
          </li>
        </ul>
      </div>
    </footer>
  )
}
