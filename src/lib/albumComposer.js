// Deterministic layout composer built from the same block catalog Gemini uses.
//
// This is the floor on album quality. It runs in three situations:
//   1. Gemini's HTML for a chapter failed, was empty, or didn't survive
//      sanitization — the chapter still gets a designed layout, not a bare grid.
//   2. Gemini referenced only some of a chapter's photos — the rest are appended
//      in a matching block so a photo can never silently vanish from an album.
//   3. No API key / quota exhausted — the whole album still builds and looks
//      intentional, just without bespoke copy.
//
// Recipes are chosen from photo count and real orientation, and rotated by
// chapter index so consecutive chapters don't come out identical.

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function orientationOf(photo) {
  if (!photo?.width || !photo?.height) return 'landscape'
  const ratio = photo.width / photo.height
  if (ratio > 1.15) return 'landscape'
  if (ratio < 0.87) return 'portrait'
  return 'square'
}

function img(photo, extraClasses = '') {
  const alt = escapeHtml(photo.caption || '')
  const cls = ['ab-photo', extraClasses].filter(Boolean).join(' ')
  return `<img class="${cls}" data-photo-id="${escapeHtml(photo.id)}" alt="${alt}">`
}

function figure(photo, extraClasses = '') {
  if (!photo.caption) return img(photo, extraClasses)
  return `<figure class="ab-figure">${img(photo, extraClasses)}<figcaption class="ab-caption">${escapeHtml(
    photo.caption
  )}</figcaption></figure>`
}

// Majority orientation drives which aspect class a grid gets, so cells line up
// without cropping the dominant shape badly.
function majorityAspectClass(photos) {
  const tally = { landscape: 0, portrait: 0, square: 0 }
  for (const photo of photos) tally[orientationOf(photo)] += 1
  const majority = Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0]
  return majority === 'portrait' ? 'ab-photo-portrait' : majority === 'square' ? 'ab-photo-square' : 'ab-photo-landscape'
}

function romanNumeral(n) {
  const table = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ]
  let remaining = n
  let out = ''
  for (const [value, symbol] of table) {
    while (remaining >= value) {
      out += symbol
      remaining -= value
    }
  }
  return out || 'I'
}

// ---------------------------------------------------------------------------
// Photo-only arrangements, indexed by how many photos there are.
// ---------------------------------------------------------------------------

function arrangeOne(photos) {
  return `<div class="ab-bleed">${figure(photos[0], 'ab-photo-shadow')}</div>`
}

function arrangeTwo(photos, variant) {
  if (variant === 0) {
    return `<div class="ab-diptych">${photos.map((p) => figure(p, majorityAspectClass(photos))).join('')}</div>`
  }
  return `<div class="ab-collage">${photos
    .map((p, i) => `<div class="ab-tape">${img(p, i === 0 ? 'ab-photo-tilt-l' : 'ab-photo-tilt-r')}</div>`)
    .join('')}</div>`
}

function arrangeThree(photos, variant) {
  if (variant === 0) {
    return `<div class="ab-triptych">${photos.map((p) => img(p, majorityAspectClass(photos))).join('')}</div>`
  }
  const [feature, ...rest] = photos
  return `<div class="ab-split-wide-left ab-split-top">${img(feature, 'ab-photo-portrait')}<div class="ab-stack">${rest
    .map((p) => img(p, 'ab-photo-landscape'))
    .join('')}</div></div>`
}

function arrangeFive(photos) {
  const [feature, ...rest] = photos
  return `<div class="ab-mosaic">${img(feature, 'ab-photo-fill')}${rest
    .map((p) => img(p, 'ab-photo-fill'))
    .join('')}</div>`
}

function arrangeMany(photos, variant) {
  if (variant === 0) return `<div class="ab-masonry-3">${photos.map((p) => figure(p)).join('')}</div>`
  if (variant === 1) {
    const aspect = majorityAspectClass(photos)
    return `<div class="ab-grid-3">${photos.map((p) => img(p, `${aspect} ab-photo-zoom`)).join('')}</div>`
  }
  return `<div class="ab-masonry-2">${photos.map((p) => figure(p)).join('')}</div>`
}

// Photos only, no surrounding narrative — also used to append leftovers.
export function arrangePhotos(photos, variant = 0) {
  if (photos.length === 0) return ''
  if (photos.length === 1) return arrangeOne(photos)
  if (photos.length === 2) return arrangeTwo(photos, variant % 2)
  if (photos.length === 3) return arrangeThree(photos, variant % 2)
  if (photos.length === 4) {
    return `<div class="ab-grid-2">${photos.map((p) => figure(p, majorityAspectClass(photos))).join('')}</div>`
  }
  if (photos.length === 5) return arrangeFive(photos)
  return arrangeMany(photos, variant % 3)
}

// ---------------------------------------------------------------------------
// Full chapter / hero bodies
// ---------------------------------------------------------------------------

// Chapter bodies alternate between three narrative shapes so an album built
// entirely by this composer still has visual rhythm.
export function composeChapterHtml(chapter, photos, index = 0) {
  if (photos.length === 0) return ''

  // A single photo gets the full-bleed treatment on its own. The multi-photo
  // shapes below all pair a lead image with something else, and with nothing to
  // pair it with they leave a large empty column.
  if (photos.length === 1) {
    return `<div class="ab-bleed">${figure(photos[0], 'ab-photo-shadow')}</div>`
  }

  const numeral = romanNumeral(index + 1)
  const captioned = photos.find((p) => p.caption)
  const shape = index % 3

  if (shape === 0) {
    return `<div class="ab-stack-loose">
  <div class="ab-row"><div class="ab-numeral">${numeral}</div><div class="ab-rule-accent"></div></div>
  ${arrangePhotos(photos, index)}
</div>`
  }

  if (shape === 1) {
    return `<div class="ab-stack-loose">
  ${arrangePhotos(photos, index)}
  ${captioned ? `<blockquote class="ab-pullquote">${escapeHtml(captioned.caption)}</blockquote>` : ''}
</div>`
  }

  const [lead, ...rest] = photos
  return `<div class="ab-stack-loose">
  <div class="ab-bleed">${img(lead, 'ab-photo-cinematic ab-photo-zoom')}</div>
  ${arrangePhotos(rest, index + 1)}
</div>`
}

export function composeHeroHtml(photos, { title, subtitle } = {}) {
  const cover = photos[0]
  const heading = escapeHtml(title || 'Untitled Album')
  const sub = subtitle ? `<p class="ab-subtitle">${escapeHtml(subtitle)}</p>` : ''

  if (!cover) {
    return `<div class="ab-center ab-stack"><h1 class="ab-display">${heading}</h1>${sub}</div>`
  }

  return `<div class="ab-overlay">
  ${img(cover, 'ab-photo-cinematic')}
  <div class="ab-overlay-text ab-stack-tight">
    <div class="ab-eyebrow">A photo album</div>
    <h1 class="ab-display">${heading}</h1>
    ${sub}
  </div>
</div>`
}

// Appends any photos Gemini left unreferenced, so the stored layout always
// accounts for every photo in the chapter.
export function appendMissingPhotos(html, missingPhotos, variant = 0) {
  if (missingPhotos.length === 0) return html
  const block = arrangePhotos(missingPhotos, variant)
  return html ? `<div class="ab-stack-loose">${html}${block}</div>` : block
}
