import AlbumBlock from './AlbumBlock'

function formatDateRange(start, end) {
  if (!start) return null
  const startDate = new Date(start)
  const endDate = end ? new Date(end) : startDate
  const sameMonth =
    startDate.getFullYear() === endDate.getFullYear() && startDate.getMonth() === endDate.getMonth()

  if (sameMonth) return endDate.toLocaleDateString([], { month: 'long', year: 'numeric' })
  if (startDate.getFullYear() === endDate.getFullYear()) {
    return `${startDate.toLocaleDateString([], { month: 'short' })}–${endDate.toLocaleDateString([], {
      month: 'short',
      year: 'numeric',
    })}`
  }
  return `${startDate.toLocaleDateString([], { month: 'short', year: 'numeric' })} – ${endDate.toLocaleDateString([], {
    month: 'short',
    year: 'numeric',
  })}`
}

function Stat({ value, label }) {
  return (
    <div style={{ minWidth: '72px' }}>
      <div
        style={{
          fontFamily: 'var(--font-heading)',
          fontSize: 'clamp(22px, 3vw, 32px)',
          lineHeight: 1.1,
          color: 'var(--accent-color)',
        }}
      >
        {value}
      </div>
      <div
        style={{
          fontSize: '11px',
          textTransform: 'uppercase',
          letterSpacing: '0.12em',
          color: 'var(--text-soft)',
          marginTop: '4px',
        }}
      >
        {label}
      </div>
    </div>
  )
}

export default function AlbumHero({ hero, stats, photoById, onPhotoClick }) {
  const dateRangeLabel = formatDateRange(stats.dateRange?.start, stats.dateRange?.end)

  const items = [
    stats.countryCount > 1 && { value: stats.countryCount, label: 'Countries' },
    stats.cityCount > 0 && { value: stats.cityCount, label: stats.cityCount === 1 ? 'Place' : 'Places' },
    { value: stats.photoCount, label: stats.photoCount === 1 ? 'Photo' : 'Photos' },
    dateRangeLabel && { value: dateRangeLabel, label: 'When' },
  ].filter(Boolean)

  return (
    <header>
      <AlbumBlock className="ab-hero" html={hero?.bodyHtml} photoById={photoById} onPhotoClick={onPhotoClick} />

      <div
        style={{
          display: 'flex',
          gap: 'clamp(24px, 5vw, 56px)',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          padding: 'calc(var(--spacing) * 1.5) clamp(18px, 5vw, 60px)',
          borderBottom: '1px solid var(--border-color)',
          backgroundColor: 'var(--surface-color)',
        }}
      >
        {items.map((item) => (
          <Stat key={item.label} value={item.value} label={item.label} />
        ))}
      </div>
    </header>
  )
}
