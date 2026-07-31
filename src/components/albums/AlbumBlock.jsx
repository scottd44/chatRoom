import { useEffect, useMemo } from 'react'
import { prepareBlockHtml } from '../../lib/albumBlockHtml'
import { ALBUM_BLOCK_CSS } from './blockCatalog'

const STYLE_ID = 'album-block-catalog-styles'

// The catalog stylesheet is identical for every block on every album, so it is
// injected once per document rather than duplicated per block. Every rule in it
// is scoped under `.ab-root`, so it can't reach the surrounding app chrome.
function ensureCatalogStyles() {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = ALBUM_BLOCK_CSS
  document.head.appendChild(style)
}

// Renders one Gemini-authored (or composer-authored) album section inline in
// the React tree. See the security note at the top of lib/albumBlockHtml.js for
// why this is no longer a sandboxed iframe: sanitizeBlockHtml() is the boundary,
// and rendering inline is what makes full-bleed heroes, a shared lightbox,
// scroll choreography and a single webfont load possible at all.
export default function AlbumBlock({ html, photoById, onPhotoClick, className = '' }) {
  useEffect(ensureCatalogStyles, [])

  const prepared = useMemo(() => prepareBlockHtml(html, photoById), [html, photoById])

  if (!prepared) return null

  // Click/keyboard are delegated off the container rather than bound per image,
  // since the markup is set via innerHTML and has no React handles.
  function photoIdFrom(target) {
    const img = target.closest?.('img[data-photo-id]')
    return img?.getAttribute('data-photo-id') ?? null
  }

  return (
    <div
      className={`ab-root ${className}`.trim()}
      onClick={(e) => {
        const id = photoIdFrom(e.target)
        if (id) onPhotoClick?.(id)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        const id = photoIdFrom(e.target)
        if (!id) return
        e.preventDefault()
        onPhotoClick?.(id)
      }}
      dangerouslySetInnerHTML={{ __html: prepared }}
    />
  )
}
