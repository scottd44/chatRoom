import { motion } from 'framer-motion'
import ChapterPhotoGrid from './ChapterPhotoGrid'
import QuoteCard from './QuoteCard'
import { revealOnScroll } from './motion'

function formatDateRange(start, end) {
  if (!start) return null
  const startDate = new Date(start)
  const endDate = end ? new Date(end) : startDate
  const startLabel = startDate.toLocaleDateString([], { month: 'short' }).toUpperCase()
  const endLabel = endDate.toLocaleDateString([], { month: 'short', year: 'numeric' }).toUpperCase()
  return startLabel === endLabel.slice(0, startLabel.length) ? endLabel : `${startLabel} & ${endLabel}`
}

export default function ChapterSection({ chapter, photoById }) {
  const chapterPhotos = chapter.photoIds.map((id) => photoById.get(id)).filter(Boolean)
  if (chapterPhotos.length === 0) return null

  const dateLabel = formatDateRange(chapter.dateRange?.start, chapter.dateRange?.end)
  const quotePhoto = chapter.quote?.photoId != null ? photoById.get(chapter.quote.photoId) : null

  return (
    <motion.section
      id={`chapter-${chapter.chapterId}`}
      {...revealOnScroll}
      style={{ padding: 'calc(var(--spacing) * 1.5)', scrollMarginTop: '60px' }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '28px', color: 'var(--text-color)', margin: 0 }}>
          {chapter.title} {chapter.flagEmoji}
        </h2>
        {dateLabel && (
          <div style={{ fontSize: '12px', letterSpacing: '0.06em', color: 'var(--text-color)', opacity: 0.6 }}>
            {dateLabel}
          </div>
        )}
      </div>
      <div style={{ height: '1px', backgroundColor: 'var(--surface-color)', margin: 'var(--spacing) 0' }} />

      {chapter.blurb && (
        <p
          style={{
            fontFamily: 'var(--font-body)',
            color: 'var(--text-color)',
            opacity: 0.85,
            marginTop: 0,
            marginBottom: 'var(--spacing)',
          }}
        >
          {chapter.blurb}
        </p>
      )}

      <ChapterPhotoGrid photos={chapterPhotos} featuredPhotoId={chapter.featuredPhotoId} />

      {chapter.quote?.text && (
        <div style={{ marginTop: 'var(--spacing)' }}>
          <QuoteCard photos={quotePhoto ? [quotePhoto] : []} caption={chapter.quote.text} />
        </div>
      )}
    </motion.section>
  )
}
