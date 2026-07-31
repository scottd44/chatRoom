import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { computeJustifiedLayout } from '../../lib/justifiedLayout'
import { useIsMobile } from '../../lib/useIsMobile'
import { staggerContainer, staggerChild, hoverLift } from './motion'

function useContainerWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return [ref, width]
}

function Row({ items, gap }) {
  return (
    <div style={{ display: 'flex', gap: `${gap}px`, marginBottom: `${gap}px` }}>
      {items.map((photo) => (
        <motion.img
          key={photo.id}
          variants={staggerChild}
          {...hoverLift}
          src={photo.url}
          alt={photo.caption || ''}
          style={{
            width: `${photo.renderWidth}px`,
            height: `${photo.renderHeight}px`,
            objectFit: 'cover',
            borderRadius: 'var(--corner-radius)',
            display: 'block',
          }}
        />
      ))}
    </div>
  )
}

export default function ChapterPhotoGrid({ photos, featuredPhotoId }) {
  const [containerRef, containerWidth] = useContainerWidth()
  const isMobile = useIsMobile()

  const featured = featuredPhotoId ? photos.find((p) => p.id === featuredPhotoId) : null
  const rest = featured ? photos.filter((p) => p.id !== featuredPhotoId) : photos

  const targetRowHeight = isMobile ? 130 : 220
  const gap = isMobile ? 8 : 12

  const featuredRows = featured
    ? computeJustifiedLayout([featured], containerWidth, { targetRowHeight: targetRowHeight * 1.6, gap })
    : []
  const restRows = computeJustifiedLayout(rest, containerWidth, { targetRowHeight, gap })

  return (
    <motion.div
      ref={containerRef}
      variants={staggerContainer()}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '-60px' }}
    >
      {containerWidth > 0 &&
        [...featuredRows, ...restRows].map((row, i) => <Row key={i} items={row} gap={gap} />)}
    </motion.div>
  )
}
