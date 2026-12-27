export default function SearchField({ value, onChange }) {
  return (
    <div className="search" role="search">
      <label className="search__label" htmlFor="search">
        Search the collection
      </label>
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
  )
}
