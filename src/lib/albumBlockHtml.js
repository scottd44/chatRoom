import { ALBUM_BLOCK_CLASSES } from '../components/albums/blockCatalog'

// Hygiene + layout pass over the HTML Gemini authors for hero/chapter bodies.
//
// SECURITY NOTE — this sanitizer IS the boundary.
// Album blocks used to render in per-block `<iframe sandbox="allow-scripts">`,
// with this pass treated as a nicety on top. That was given up deliberately:
// an iframe per block makes a genuinely good album impossible (no full-bleed
// hero, no lightbox, no cross-block scroll choreography, a fresh webfont
// download per chapter, and permanent height-measurement jank). Blocks now
// render inline in the React tree, so this pass has to hold on its own. It is
// therefore strictly allowlist-based on all four axes:
//
//   1. tags      — allowlist; unknown tags are unwrapped, dangerous ones dropped
//   2. attributes— allowlist (class/style/alt, plus data-photo-id on <img>)
//   3. classes   — allowlist, derived from the stylesheet itself
//   4. CSS props — allowlist of layout/type properties, with url()/expression()
//                  /@import/backslash-escape values rejected outright
//
// Nothing executable survives: no script/style/iframe/svg/a/form, no event
// handlers (they aren't in the attribute allowlist), no href/src/srcset, no
// comment nodes, and no non-HTML-namespace elements (the classic mXSS route).
// Note the model's output is not attacker-controlled to begin with — it is
// constrained JSON from our own prompt — so this is defense against a
// misbehaving model, not against a determined adversary with an input channel.
//
// AI Studio artifacts still use the iframe sandbox, and must: those are
// deliberately arbitrary, script-bearing HTML. Albums are not.

const ALLOWED_TAGS = new Set([
  'DIV', 'SECTION', 'FIGURE', 'FIGCAPTION', 'IMG', 'H1', 'H2', 'H3', 'H4',
  'P', 'SPAN', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'BR', 'EM', 'STRONG',
])

// Removed outright, contents and all — unlike unknown tags, which are unwrapped
// so their text survives. These either carry executable payloads or have
// content that isn't meant to be displayed.
const ALWAYS_REMOVE_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'FORM',
  'INPUT', 'BUTTON', 'SVG', 'MATH', 'VIDEO', 'AUDIO', 'SOURCE', 'BASE', 'A',
  'TEMPLATE', 'NOSCRIPT', 'TEXTAREA', 'SELECT', 'OPTION',
])

const ALLOWED_ATTRS = new Set(['class', 'style', 'alt'])

// Layout and typography only. Anything not listed is dropped, so a new CSS
// capability has to be added here on purpose rather than slipping through.
const ALLOWED_STYLE_PROPS = new Set([
  'display', 'flex', 'flex-direction', 'flex-wrap', 'flex-basis', 'flex-grow', 'flex-shrink',
  'align-items', 'align-self', 'justify-content', 'justify-self', 'order', 'gap', 'row-gap', 'column-gap',
  'grid-template-columns', 'grid-template-rows', 'grid-column', 'grid-row', 'grid-auto-flow', 'grid-auto-rows',
  'column-count', 'column-gap',
  'width', 'min-width', 'max-width', 'height', 'min-height', 'max-height', 'aspect-ratio',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-inline', 'margin-block',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block',
  'text-align', 'text-transform', 'letter-spacing', 'line-height', 'font-size', 'font-weight', 'font-style',
  'color', 'background-color', 'opacity', 'border-radius', 'box-shadow', 'border', 'border-color', 'border-width',
  'object-fit', 'object-position', 'overflow', 'transform', 'filter', 'mix-blend-mode', 'font-family',
])

const UNSAFE_VALUE = /url\(|expression\(|javascript:|@import|\\|<|behavior|binding/i

const MAX_DEPTH = 32

const ASPECT_CLASSES = [
  'ab-photo-square',
  'ab-photo-portrait',
  'ab-photo-landscape',
  'ab-photo-wide',
  'ab-photo-tall',
  'ab-photo-cinematic',
  'ab-photo-round',
]

// Containers whose children must share one aspect ratio or the grid rows go
// ragged, vs. containers that are *supposed* to be ragged. normalizeLayout()
// resolves a photo against whichever of the two is its nearest ancestor.
const FIXED_RATIO_SELECTOR =
  '.ab-grid-2, .ab-grid-3, .ab-grid-4, .ab-diptych, .ab-triptych, .ab-mosaic, .ab-filmstrip'
const FREE_RATIO_SELECTOR = '.ab-masonry-2, .ab-masonry-3, .ab-collage'

function sanitizeStyleValue(value) {
  if (!value || UNSAFE_VALUE.test(value)) return ''
  return value
    .split(';')
    .map((decl) => decl.trim())
    .filter((decl) => {
      const colon = decl.indexOf(':')
      if (colon < 1) return false
      const prop = decl.slice(0, colon).trim().toLowerCase()
      return ALLOWED_STYLE_PROPS.has(prop)
    })
    .join('; ')
}

function sanitizeClassValue(value) {
  if (!value) return ''
  return value
    .split(/\s+/)
    .filter((name) => ALBUM_BLOCK_CLASSES.has(name))
    .join(' ')
}

function sanitizeAttributes(el) {
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase()

    if (el.tagName === 'IMG' && name === 'data-photo-id') continue

    if (!ALLOWED_ATTRS.has(name)) {
      el.removeAttribute(attr.name)
      continue
    }

    const cleaned =
      name === 'style' ? sanitizeStyleValue(attr.value)
      : name === 'class' ? sanitizeClassValue(attr.value)
      : attr.value

    if (cleaned) el.setAttribute(name, cleaned)
    else el.removeAttribute(name)
  }
}

function walk(container, validPhotoIds, depth) {
  for (const node of Array.from(container.childNodes)) {
    if (node.nodeType === Node.COMMENT_NODE) {
      node.remove()
      continue
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue

    const el = node

    // Anything outside the HTML namespace (SVG/MathML) is the standard mXSS
    // route: it re-parses differently than it serializes. Drop it wholesale.
    if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || ALWAYS_REMOVE_TAGS.has(el.tagName)) {
      el.remove()
      continue
    }

    if (depth >= MAX_DEPTH) {
      el.remove()
      continue
    }

    // Descendants first, so unwrapping this element can't promote unsanitized
    // grandchildren into the output.
    walk(el, validPhotoIds, depth + 1)

    if (!ALLOWED_TAGS.has(el.tagName)) {
      while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el)
      el.remove()
      continue
    }

    sanitizeAttributes(el)

    if (el.tagName === 'IMG') {
      const photoId = el.getAttribute('data-photo-id')
      if (!photoId || !validPhotoIds.has(String(photoId))) {
        el.remove()
        continue
      }
      // The base class is what the whole media system hangs off; Gemini
      // occasionally emits only an aspect class.
      el.classList.add('ab-photo')
    }
  }
}

// Run once, right after Gemini responds, before anything is stored.
export function sanitizeBlockHtml(html, validPhotoIds) {
  if (typeof html !== 'string' || !html.trim()) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  walk(doc.body, new Set([...validPhotoIds].map(String)), 0)
  return doc.body.innerHTML.trim()
}

// Which photo ids a stored block actually uses — drives the "no photo left
// behind" repair in geminiAlbumLayout.js.
export function collectPhotoIds(html) {
  if (typeof html !== 'string' || !html.trim()) return []
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(doc.body.querySelectorAll('img[data-photo-id]'), (img) =>
    img.getAttribute('data-photo-id')
  )
}

function orientationOf(photo) {
  if (!photo?.width || !photo?.height) return 'landscape'
  const ratio = photo.width / photo.height
  if (ratio > 1.15) return 'landscape'
  if (ratio < 0.87) return 'portrait'
  return 'square'
}

const ORIENTATION_CLASS = {
  landscape: 'ab-photo-landscape',
  portrait: 'ab-photo-portrait',
  square: 'ab-photo-square',
}

function hasAspectClass(img) {
  return ASPECT_CLASSES.some((c) => img.classList.contains(c))
}

// Two quality guarantees the model can't be relied on for:
//  - inside grid-like containers every photo gets the SAME aspect class, chosen
//    from the majority real orientation, so rows never go ragged;
//  - everywhere else a photo with no aspect class is pinned to its own true
//    ratio, so it renders uncropped and reserves correct space (no CLS).
function normalizeLayout(doc, photoById) {
  const allImgs = Array.from(doc.body.querySelectorAll('img[data-photo-id]'))

  // Group photos by the nearest ratio-relevant ancestor. Using closest() with
  // both selectors at once means a masonry nested inside a grid still wins for
  // its own children, rather than the outer grid forcing them all square.
  const byContainer = new Map()
  for (const img of allImgs) {
    const container = img.closest(`${FIXED_RATIO_SELECTOR}, ${FREE_RATIO_SELECTOR}`)
    if (!container || !container.matches(FIXED_RATIO_SELECTOR)) continue
    if (!byContainer.has(container)) byContainer.set(container, [])
    byContainer.get(container).push(img)
  }

  for (const imgs of byContainer.values()) {
    const bare = imgs.filter((img) => !hasAspectClass(img) && !img.classList.contains('ab-photo-fill'))
    if (bare.length === 0) continue

    const tally = { landscape: 0, portrait: 0, square: 0 }
    for (const img of imgs) tally[orientationOf(photoById[img.getAttribute('data-photo-id')])] += 1
    const majority = Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0]

    for (const img of bare) img.classList.add(ORIENTATION_CLASS[majority])
  }

  // Everything still without a forced ratio renders at its own true proportions.
  for (const img of allImgs) {
    if (hasAspectClass(img) || img.classList.contains('ab-photo-fill')) continue
    const photo = photoById[img.getAttribute('data-photo-id')]
    if (!photo?.width || !photo?.height) continue
    const style = img.getAttribute('style')
    img.setAttribute('style', `${style ? `${style}; ` : ''}aspect-ratio: ${photo.width} / ${photo.height}`)
  }
}

// Run at view time, never at generation time: signed photo URLs expire after
// an hour, so they must not be baked into stored layout HTML.
// photoById: { [id]: { url, width, height, caption } }
export function prepareBlockHtml(html, photoById) {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')

  for (const img of Array.from(doc.body.querySelectorAll('img[data-photo-id]'))) {
    const photoId = img.getAttribute('data-photo-id')
    const photo = photoById[photoId]
    if (!photo?.url) {
      img.remove()
      continue
    }
    img.setAttribute('src', photo.url)
    img.setAttribute('loading', 'lazy')
    img.setAttribute('decoding', 'async')
    // Every photo opens the lightbox, so every photo has to be reachable by
    // keyboard too (AlbumBlock delegates click + Enter/Space off these).
    img.setAttribute('tabindex', '0')
    if (photo.width) img.setAttribute('width', String(photo.width))
    if (photo.height) img.setAttribute('height', String(photo.height))
    if (!img.getAttribute('alt') && photo.caption) img.setAttribute('alt', photo.caption)
  }

  normalizeLayout(doc, photoById)
  return doc.body.innerHTML
}
