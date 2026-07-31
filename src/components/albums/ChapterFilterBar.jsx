import { scrollToChapter } from './chapterScroll'

export default function ChapterFilterBar({ chapters, activeChapterId }) {
  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        backgroundColor: 'var(--bg-color)',
        borderBottom: '1px solid var(--surface-color)',
        overflowX: 'auto',
        whiteSpace: 'nowrap',
        padding: '0 calc(var(--spacing) * 1.5)',
      }}
    >
      <button
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        style={{
          background: 'none',
          border: 'none',
          borderBottom: !activeChapterId ? '2px solid var(--accent-color)' : '2px solid transparent',
          color: 'var(--text-color)',
          fontFamily: 'var(--font-body)',
          fontSize: '13px',
          padding: '12px 10px',
          cursor: 'pointer',
        }}
      >
        All
      </button>
      {chapters.map((chapter) => (
        <button
          key={chapter.chapterId}
          onClick={() => scrollToChapter(chapter.chapterId)}
          style={{
            background: 'none',
            border: 'none',
            borderBottom: chapter.chapterId === activeChapterId ? '2px solid var(--accent-color)' : '2px solid transparent',
            color: 'var(--text-color)',
            fontFamily: 'var(--font-body)',
            fontSize: '13px',
            padding: '12px 10px',
            cursor: 'pointer',
          }}
        >
          {chapter.flagEmoji ? `${chapter.flagEmoji} ` : ''}
          {chapter.title}
        </button>
      ))}
    </div>
  )
}
