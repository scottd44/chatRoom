import { motion } from 'framer-motion'

export default function QuoteCard({ photos, caption }) {
  const photo = photos[0]

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      style={{
        display: 'flex',
        gap: 'var(--spacing)',
        alignItems: 'center',
        backgroundColor: 'var(--surface-color)',
        borderRadius: 'var(--corner-radius)',
        padding: 'var(--spacing)',
        borderLeft: '4px solid var(--accent-color)',
      }}
    >
      {photo && (
        <img
          src={photo.url}
          alt=""
          style={{
            width: '72px',
            height: '72px',
            objectFit: 'cover',
            borderRadius: 'var(--corner-radius)',
            flexShrink: 0,
          }}
        />
      )}
      <blockquote
        style={{
          margin: 0,
          fontFamily: 'var(--font-heading)',
          fontStyle: 'italic',
          fontSize: '18px',
          color: 'var(--text-color)',
        }}
      >
        {caption || photo?.caption}
      </blockquote>
    </motion.div>
  )
}
