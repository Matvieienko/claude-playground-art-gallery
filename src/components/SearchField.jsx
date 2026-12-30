// Only the bar with the field is sticky. The label scrolls away, so the bar does
// not change its height when it sticks.
export default function SearchField({ value, onChange }) {
  return (
    <>
      <label className="search-label" htmlFor="search">
        Search the collection
      </label>
      <div className="search" role="search">
        <div className="search__box">
          <svg
            className="search__icon"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5L21 21" />
          </svg>
          <input
            className="search__input"
            id="search"
            type="search"
            placeholder="Artist or title in English"
            autoComplete="off"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      </div>
    </>
  )
}
