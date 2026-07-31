import { useEffect, useMemo, useRef, useState } from 'react'
import { resolveTheme } from '../../lib/albumThemePresets'
import { themeToCssVars } from './themeVars'
import AlbumHero from './AlbumHero'
import JourneyMap from './JourneyMap'
import ChapterFilterBar from './ChapterFilterBar'
import ChapterSection from './ChapterSection'
import PhotoLightbox from './PhotoLightbox'

function NeedsRebuild() {
  return (
    <div
      style={{
        padding: '64px 28px',
        textAlign: 'center',
        color: 'var(--muted)',
        maxWidth: '460px',
        margin: '0 auto',
        lineHeight: 1.6,
      }}
    >
      <div style={{ fontSize: '32px', marginBottom: '12px' }}>🧱</div>
      This album was built with an older layout. Open it in Albums and run <strong>Refine</strong> once to
      rebuild it with the current design system.
    </div>
  )
}

export default function AlbumRenderer({ theme, layout, layoutVersion, photos }) {
  const [activeChapterId, setActiveChapterId] = useState(null)
  const [lightboxPhotoId, setLightboxPhotoId] = useState(null)
  const rootRef = useRef(null)

  const chapters = useMemo(() => layout?.chapters ?? [], [layout])
  const chapterKey = chapters.map((c) => c.chapterId).join(',')

  // Highlights the chapter nearest the middle of the viewport. rootMargin is
  // asymmetric so the active chapter flips at the point it visually dominates,
  // not the moment its first pixel appears.
  useEffect(() => {
    if (chapters.length === 0) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting)
        if (visible.length > 0) {
          setActiveChapterId(visible[0].target.id.replace('chapter-', ''))
        }
      },
      { rootMargin: '-45% 0px -45% 0px' }
    )

    for (const chapter of chapters) {
      const el = document.getElementById(`chapter-${chapter.chapterId}`)
      if (el) observer.observe(el)
    }

    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterKey])

  // Photos are keyed by id for O(1) lookup during HTML preparation, and kept in
  // album order for lightbox paging.
  const photoById = useMemo(() => {
    const map = {}
    for (const photo of photos) map[photo.id] = photo
    return map
  }, [photos])

  const orderedPhotos = useMemo(() => {
    const seen = new Set()
    const ordered = []
    for (const chapter of chapters) {
      for (const id of chapter.photoIds ?? []) {
        if (seen.has(String(id))) continue
        seen.add(String(id))
        if (photoById[id]) ordered.push(photoById[id])
      }
    }
    // Anything not claimed by a chapter still needs to be reachable.
    for (const photo of photos) {
      if (!seen.has(String(photo.id))) ordered.push(photo)
    }
    return ordered
  }, [chapters, photoById, photos])

  if (layoutVersion == null || layoutVersion < 2 || !layout?.chapters) {
    return <NeedsRebuild />
  }

  const resolvedTheme = resolveTheme(theme?.presetId, theme?.tuning)
  const geoChapters = chapters.filter((c) => c.lat != null)

  return (
    <div
      ref={rootRef}
      style={{
        ...themeToCssVars(resolvedTheme),
        backgroundColor: 'var(--bg-color)',
        color: 'var(--text-color)',
        fontFamily: 'var(--font-body)',
        minHeight: '100%',
      }}
    >
      <AlbumHero
        hero={layout.hero}
        photoById={photoById}
        onPhotoClick={setLightboxPhotoId}
        stats={{
          cityCount: new Set(chapters.map((c) => c.city).filter(Boolean)).size,
          countryCount: new Set(chapters.map((c) => c.country).filter(Boolean)).size,
          photoCount: photos.length,
          dateRange: {
            start: chapters.map((c) => c.dateRange?.start).filter(Boolean).sort()[0],
            end: chapters.map((c) => c.dateRange?.end).filter(Boolean).sort().at(-1),
          },
        }}
      />

      {chapters.length > 1 && (
        <ChapterFilterBar chapters={chapters} activeChapterId={activeChapterId} scrollRootRef={rootRef} />
      )}

      {geoChapters.length > 0 && (
        <section className="ab-root ab-canvas" style={{ paddingBlock: 'clamp(40px, 7vw, 80px)' }}>
          <div style={{ marginBottom: 'var(--spacing)' }}>
            <div
              style={{
                fontSize: '11px',
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: 'var(--accent-color)',
                fontWeight: 600,
                marginBottom: '8px',
              }}
            >
              The route
            </div>
            <h2
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: 'clamp(24px, 3.4vw, 38px)',
                color: 'var(--text-color)',
                margin: '0 0 6px',
              }}
            >
              {geoChapters.length === 1 ? 'Where this happened' : 'Everywhere we went'}
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-soft)', margin: 0 }}>
              Tap a pin to jump to that chapter.
            </p>
          </div>
          <JourneyMap chapters={geoChapters} theme={resolvedTheme} activeChapterId={activeChapterId} />
        </section>
      )}

      {chapters.map((chapter, index) => (
        <ChapterSection
          key={chapter.chapterId}
          chapter={chapter}
          index={index}
          total={chapters.length}
          photoById={photoById}
          onPhotoClick={setLightboxPhotoId}
        />
      ))}

      <footer
        style={{
          padding: 'clamp(36px, 6vw, 72px) 28px',
          textAlign: 'center',
          borderTop: '1px solid var(--border-color)',
          color: 'var(--text-soft)',
          fontSize: '12px',
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
        }}
      >
        {layout.albumTitle || 'End of album'}
      </footer>

      <PhotoLightbox
        photos={orderedPhotos}
        activeId={lightboxPhotoId}
        onChange={setLightboxPhotoId}
        onClose={() => setLightboxPhotoId(null)}
      />
    </div>
  )
}
