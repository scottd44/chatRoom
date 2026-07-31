import { motion } from 'framer-motion'
import AlbumBlock from './AlbumBlock'
import { revealOnScroll } from './motion'

function formatDateRange(start, end) {
  if (!start) return null
  const startDate = new Date(start)
  const endDate = end ? new Date(end) : startDate
  const opts = { month: 'short', day: 'numeric' }

  if (startDate.toDateString() === endDate.toDateString()) {
    return startDate.toLocaleDateString([], { ...opts, year: 'numeric' })
  }
  if (startDate.getFullYear() === endDate.getFullYear()) {
    return `${startDate.toLocaleDateString([], opts)} – ${endDate.toLocaleDateString([], {
      ...opts,
      year: 'numeric',
    })}`
  }
  return `${startDate.toLocaleDateString([], { ...opts, year: 'numeric' })} – ${endDate.toLocaleDateString([], {
    ...opts,
    year: 'numeric',
  })}`
}

// The section header (number, title, date) is React-owned chrome so it is
// identical across every chapter and every album; the Gemini/composer body owns
// everything below it. The layout prompt is told not to repeat the title, so
// these never collide.
export default function ChapterSection({ chapter, index, total, photoById, onPhotoClick }) {
  if (!chapter.photoIds || chapter.photoIds.length === 0) return null

  const dateLabel = formatDateRange(chapter.dateRange?.start, chapter.dateRange?.end)
  const photoCount = chapter.photoIds.length

  return (
    <motion.section
      id={`chapter-${chapter.chapterId}`}
      className="ab-root ab-canvas"
      {...revealOnScroll}
      style={{
        paddingBlock: 'clamp(44px, 8vw, 96px)',
        scrollMarginTop: '56px',
      }}
    >
      <div style={{ marginBottom: 'calc(var(--spacing) * 1.75)' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: '12px',
            fontSize: '11px',
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: 'var(--accent-color)',
            fontWeight: 600,
            marginBottom: '10px',
          }}
        >
          <span>{String(index + 1).padStart(2, '0')}</span>
          <span style={{ flex: 1, height: '1px', backgroundColor: 'var(--border-color)' }} />
          <span style={{ color: 'var(--text-soft)', fontWeight: 500 }}>
            {index + 1} of {total}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <h2
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: 'clamp(26px, 4vw, 44px)',
              lineHeight: 1.1,
              letterSpacing: '-0.015em',
              color: 'var(--text-color)',
              margin: 0,
            }}
          >
            {chapter.title}
            {chapter.flagEmoji ? ` ${chapter.flagEmoji}` : ''}
          </h2>

          <div
            style={{
              fontSize: '12.5px',
              letterSpacing: '0.04em',
              color: 'var(--text-soft)',
              display: 'flex',
              gap: '10px',
              alignItems: 'center',
            }}
          >
            {dateLabel && <span>{dateLabel}</span>}
            {dateLabel && <span style={{ opacity: 0.4 }}>·</span>}
            <span>
              {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
            </span>
          </div>
        </div>
      </div>

      <AlbumBlock html={chapter.bodyHtml} photoById={photoById} onPhotoClick={onPhotoClick} />
    </motion.section>
  )
}
