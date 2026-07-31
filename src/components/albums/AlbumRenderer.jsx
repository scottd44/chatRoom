import { useEffect, useRef, useState } from 'react'
import { resolveTheme } from '../../lib/albumThemePresets'
import { themeToCssVars } from './themeVars'
import AlbumHero from './AlbumHero'
import JourneyMap from './JourneyMap'
import ChapterFilterBar from './ChapterFilterBar'
import ChapterSection from './ChapterSection'

export default function AlbumRenderer({ theme, layout, layoutVersion, photos }) {
  const [activeChapterId, setActiveChapterId] = useState(null)
  const observerRef = useRef(null)

  const chapters = layout?.chapters ?? []

  useEffect(() => {
    if (observerRef.current) observerRef.current.disconnect()
    if (chapters.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting)
        if (visible) setActiveChapterId(visible.target.id.replace('chapter-', ''))
      },
      { rootMargin: '-40% 0px -50% 0px' }
    )

    for (const chapter of chapters) {
      const el = document.getElementById(`chapter-${chapter.chapterId}`)
      if (el) observer.observe(el)
    }

    observerRef.current = observer
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapters.map((c) => c.chapterId).join(',')])

  if (layoutVersion == null || layoutVersion < 2 || !layout?.chapters) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
        This album was built with an older layout. Reopen it in Albums and click "Apply changes" under Refine
        to rebuild it with the new design.
      </div>
    )
  }

  const resolvedTheme = resolveTheme(theme?.presetId, theme?.tuning)
  const photoById = new Map(photos.map((p) => [p.id, p]))

  return (
    <div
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
        photos={photos}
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

      <ChapterFilterBar chapters={chapters} activeChapterId={activeChapterId} />

      {chapters.some((c) => c.lat != null) && (
        <div style={{ padding: 'calc(var(--spacing) * 1.5)' }}>
          <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '24px', margin: '0 0 4px' }}>The Journey</h2>
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '13px', opacity: 0.7, margin: '0 0 var(--spacing)' }}>
            Click a pin to browse that location's photos
          </p>
          <JourneyMap chapters={chapters} theme={resolvedTheme} activeChapterId={activeChapterId} />
        </div>
      )}

      {chapters.map((chapter) => (
        <ChapterSection key={chapter.chapterId} chapter={chapter} photoById={photoById} />
      ))}
    </div>
  )
}
