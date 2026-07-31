import { useEffect, useRef } from 'react'
import { scrollToChapter } from './chapterScroll'

export default function ChapterFilterBar({ chapters, activeChapterId, scrollRootRef }) {
  const barRef = useRef(null)

  // Keep the active tab in view as the reader scrolls past chapters, so the bar
  // stays a usable position indicator on narrow screens.
  useEffect(() => {
    if (!activeChapterId || !barRef.current) return
    const tab = barRef.current.querySelector(`[data-chapter-tab="${CSS.escape(activeChapterId)}"]`)
    tab?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }, [activeChapterId])

  function tabStyle(isActive) {
    return {
      background: 'none',
      border: 'none',
      borderBottom: `2px solid ${isActive ? 'var(--accent-color)' : 'transparent'}`,
      color: isActive ? 'var(--text-color)' : 'var(--text-soft)',
      fontFamily: 'var(--font-body)',
      fontSize: '13px',
      fontWeight: isActive ? 600 : 400,
      padding: '13px 12px',
      cursor: 'pointer',
      whiteSpace: 'nowrap',
      flexShrink: 0,
    }
  }

  return (
    <nav
      ref={barRef}
      aria-label="Album chapters"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        display: 'flex',
        backgroundColor: 'var(--bg-color)',
        borderBottom: '1px solid var(--border-color)',
        overflowX: 'auto',
        padding: '0 clamp(12px, 5vw, 60px)',
        scrollbarWidth: 'none',
      }}
    >
      <button
        // The album can live inside a scroll container (Albums tab) or be the
        // page itself (shared album modal) — scrollIntoView on the album root
        // is correct in both, unlike window.scrollTo.
        onClick={() => scrollRootRef?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        style={tabStyle(!activeChapterId)}
      >
        Top
      </button>

      {chapters.map((chapter) => (
        <button
          key={chapter.chapterId}
          data-chapter-tab={chapter.chapterId}
          onClick={() => scrollToChapter(chapter.chapterId)}
          style={tabStyle(chapter.chapterId === activeChapterId)}
        >
          {chapter.flagEmoji ? `${chapter.flagEmoji} ` : ''}
          {chapter.title}
        </button>
      ))}
    </nav>
  )
}
