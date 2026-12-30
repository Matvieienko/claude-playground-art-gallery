import { useLayoutEffect, useRef } from 'react'
import ArtworkCard from './ArtworkCard.jsx'

/**
 * Shows the cards from left to right: each one goes to the shortest column.
 * CSS cannot do this yet, so the cards are measured and placed here. A card
 * keeps its column until the number of columns changes, so new cards at the end
 * of `artworks` do not move the shown ones.
 */
export default function MasonryGrid({ artworks, onOpen, ref }) {
  const placed = useRef({ count: 0, columns: [] })

  useLayoutEffect(() => {
    const grid = ref.current
    const items = [...grid.children]

    function placeItems() {
      const count = Number(getComputedStyle(grid).getPropertyValue('--columns'))
      if (placed.current.count !== count) placed.current = { count, columns: [] }
      const { columns } = placed.current
      const bottoms = new Array(count).fill(0)
      // All sizes are read before the first change, or each read would cost a layout.
      const heights = items.map((item) => item.getBoundingClientRect().height)
      items.forEach((item, index) => {
        columns[index] ??= bottoms.indexOf(Math.min(...bottoms))
        const column = columns[index]
        item.style.setProperty('--column', column)
        item.style.top = `${bottoms[column]}px`
        bottoms[column] += heights[index]
      })
      grid.style.height = `${Math.max(...bottoms)}px`
    }

    placeItems()
    // The size of a card changes with the window, the fonts and a failed image.
    const observer = new ResizeObserver(placeItems)
    items.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [artworks, ref])

  return (
    <ul className="grid" ref={ref}>
      {artworks.map((artwork) => (
        <li key={artwork.id}>
          <ArtworkCard artwork={artwork} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  )
}
