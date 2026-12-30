import ExternalLink from './ExternalLink.jsx'

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <section>
          <h2 className="footer__title">Visit the museum online</h2>
          <p>
            <ExternalLink href="https://www.clevelandart.org/home">
              Official website of the Cleveland Museum of Art
            </ExternalLink>
          </p>
        </section>
        <section>
          <h2 className="footer__title">Open Access and CC0</h2>
          <p>
            The paintings and their data come from the museum’s{' '}
            <ExternalLink href="https://www.clevelandart.org/open-access">
              Open Access
            </ExternalLink>{' '}
            program. The museum shares its public-domain images and its collection data
            under{' '}
            <ExternalLink href="https://creativecommons.org/publicdomain/zero/1.0/">
              Creative Commons Zero (CC0)
            </ExternalLink>
            , so anyone can use them without permission.
          </p>
        </section>
        <section>
          <h2 className="footer__title">About this project</h2>
          <p>
            Art Gallery is an independent project made for educational purposes. It is not
            affiliated with or endorsed by the Cleveland Museum of Art.
          </p>
        </section>
      </div>
    </footer>
  )
}
