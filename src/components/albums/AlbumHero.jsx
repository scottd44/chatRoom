import { motion } from 'framer-motion'

function formatDateRange(start, end) {
  if (!start) return null
  const startDate = new Date(start)
  const endDate = end ? new Date(end) : startDate
  const sameYear = startDate.getFullYear() === endDate.getFullYear()
  const startLabel = startDate.toLocaleDateString([], { month: 'short' })
  const endLabel = endDate.toLocaleDateString([], { month: 'short', year: 'numeric' })
  return sameYear && startLabel !== endLabel ? `${startLabel}–${endLabel}` : endLabel
}

export default function AlbumHero({ hero, photos, stats }) {
  const heroPhoto = photos.find((p) => p.id === hero.heroPhotoId)
  const dateRangeLabel = formatDateRange(stats.dateRange?.start, stats.dateRange?.end)

  return (
    <div
      style={{
        position: 'relative',
        height: 'min(78vh, 640px)',
        minHeight: '360px',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'flex-end',
      }}
    >
      {heroPhoto?.url && (
        <img
          src={heroPhoto.url}
          alt=""
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      )}
      <div style={{ position: 'absolute', inset: 0, background: 'var(--hero-overlay)' }} />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        style={{ position: 'relative', width: '100%', padding: 'calc(var(--spacing) * 2)', color: '#fff' }}
      >
        {hero.eyebrow && (
          <div
            style={{
              textTransform: 'uppercase',
              letterSpacing: '0.12em',
              color: 'var(--accent-color)',
              fontSize: '13px',
              fontFamily: 'var(--font-body)',
              marginBottom: '8px',
            }}
          >
            {hero.eyebrow}
          </div>
        )}
        <h1
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: 'clamp(32px, 6vw, 64px)',
            margin: 0,
            lineHeight: 1.05,
          }}
        >
          {hero.headline}
        </h1>
        {hero.subtitle && (
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '16px', opacity: 0.85, marginTop: '10px' }}>
            {hero.subtitle}
          </p>
        )}

        <div style={{ display: 'flex', gap: 'calc(var(--spacing) * 2)', marginTop: 'calc(var(--spacing) * 1.5)', flexWrap: 'wrap' }}>
          {[
            [stats.cityCount, 'Cities'],
            [stats.countryCount, 'Countries'],
            [stats.photoCount, 'Photos'],
            [dateRangeLabel, null],
          ]
            .filter(([value]) => value)
            .map(([value, label], i) => (
              <div key={i}>
                <div style={{ fontFamily: 'var(--font-heading)', fontSize: '24px', color: 'var(--accent-color)' }}>
                  {value}
                </div>
                {label && (
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.7 }}>
                    {label}
                  </div>
                )}
              </div>
            ))}
        </div>
      </motion.div>

      <div
        style={{
          position: 'absolute',
          bottom: '16px',
          right: '20px',
          fontSize: '11px',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          color: '#fff',
          opacity: 0.7,
        }}
      >
        ↓ Scroll to explore
      </div>
    </div>
  )
}
