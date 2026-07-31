import { useCallback, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

// Full-screen photo viewer. Works off the album's flat photo list so arrow keys
// / swipe move through the whole album in order, not just the chapter the photo
// was clicked in.
export default function PhotoLightbox({ photos, activeId, onChange, onClose }) {
  const index = photos.findIndex((p) => String(p.id) === String(activeId))
  const photo = index >= 0 ? photos[index] : null

  const step = useCallback(
    (delta) => {
      if (index < 0 || photos.length === 0) return
      const next = (index + delta + photos.length) % photos.length
      onChange(photos[next].id)
    },
    [index, photos, onChange]
  )

  useEffect(() => {
    if (!photo) return undefined

    function onKeyDown(e) {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }

    // Freeze background scrolling while the overlay is up.
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [photo, step, onClose])

  const navButton = {
    background: 'rgba(255,255,255,0.1)',
    border: '1px solid rgba(255,255,255,0.25)',
    color: '#fff',
    borderRadius: '999px',
    width: '44px',
    height: '44px',
    fontSize: '18px',
    cursor: 'pointer',
    flexShrink: 0,
    backdropFilter: 'blur(6px)',
  }

  return (
    <AnimatePresence>
      {photo && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          // Lets an enclosing overlay (AlbumModal) tell that a photo is open,
          // so one Escape doesn't close both layers at once — two window-level
          // keydown listeners can't stop propagation from each other.
          data-album-lightbox=""
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2000,
            background: 'rgba(8, 9, 12, 0.94)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 16px',
              paddingTop: 'max(14px, env(safe-area-inset-top))',
              color: 'rgba(255,255,255,0.65)',
              fontSize: '13px',
              flexShrink: 0,
            }}
          >
            <span>
              {index + 1} / {photos.length}
            </span>
            <button onClick={onClose} style={navButton} aria-label="Close photo">
              ✕
            </button>
          </div>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '0 12px',
            }}
          >
            {photos.length > 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  step(-1)
                }}
                style={navButton}
                aria-label="Previous photo"
              >
                ‹
              </button>
            )}

            <motion.img
              key={photo.id}
              src={photo.url}
              alt={photo.caption || ''}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              style={{
                flex: 1,
                minWidth: 0,
                maxHeight: '100%',
                objectFit: 'contain',
                borderRadius: '8px',
              }}
            />

            {photos.length > 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  step(1)
                }}
                style={navButton}
                aria-label="Next photo"
              >
                ›
              </button>
            )}
          </div>

          <div
            style={{
              padding: '16px 20px',
              paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
              textAlign: 'center',
              color: 'rgba(255,255,255,0.82)',
              fontSize: '14px',
              lineHeight: 1.5,
              flexShrink: 0,
              minHeight: '52px',
            }}
          >
            {photo.caption}
            {photo.location_label && (
              <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.45)', marginTop: '4px' }}>
                {photo.location_label}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
