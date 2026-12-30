import ExternalLink from './ExternalLink.jsx'

export default function About() {
  return (
    <section className="about" id="about" aria-labelledby="about-title">
      <h2 className="about__title" id="about-title">
        About the Museum
      </h2>
      <div className="about__body">
        <p>
          The Cleveland Museum of Art stands in the Wade Park District of University
          Circle in Cleveland, Ohio. It is known internationally for its Asian and
          Egyptian art.
        </p>
        <p>
          The original Beaux-Arts building of white Georgian marble was designed by
          Hubbell &amp; Benes. Marcel Breuer designed the North Wing of 1971, and Rafael
          Viñoly the later expansion of the museum.
        </p>
        <dl className="about__facts">
          <div>
            <dt>Founded</dt>
            <dd>1913</dd>
          </div>
          <div>
            <dt>Opened to the public</dt>
            <dd>June 6, 1916</dd>
          </div>
          <div>
            <dt>Collection</dt>
            <dd>More than 61,000 works of art</dd>
          </div>
          <div>
            <dt>General admission</dt>
            <dd>Always free</dd>
          </div>
        </dl>
        <p className="about__sources">
          Sources:{' '}
          <ExternalLink href="https://www.clevelandart.org/home">
            Cleveland Museum of Art
          </ExternalLink>
          ,{' '}
          <ExternalLink href="https://en.wikipedia.org/wiki/Cleveland_Museum_of_Art">
            Wikipedia
          </ExternalLink>
        </p>
      </div>
    </section>
  )
}
