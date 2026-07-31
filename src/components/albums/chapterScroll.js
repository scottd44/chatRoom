export function scrollToChapter(chapterId) {
  document.getElementById(`chapter-${chapterId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
