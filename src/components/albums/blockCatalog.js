// The album design system — the "blueprints" Gemini composes with.
//
// ALBUM_BLOCK_CSS is the single source of truth: every class Gemini is allowed
// to use is defined here, ALBUM_BLOCK_CATALOG_DOCS describes those same classes
// to the model, and ALBUM_BLOCK_CLASSES (parsed straight back out of the CSS)
// is what the sanitizer enforces. Because the allowlist is derived from the
// stylesheet rather than hand-maintained, a class can never exist in one place
// and not the others.
//
// Everything is scoped under `.ab-root` so album styling can't leak into the
// surrounding app chrome (and vice versa) now that blocks render inline in the
// React tree rather than in per-block iframes.

export const ALBUM_BLOCK_CSS = `
.ab-root {
  --ab-pad: clamp(18px, 5vw, 60px);
  --ab-gap: var(--spacing);
  color: var(--text-color);
  font-family: var(--font-body);
  line-height: 1.6;
}
.ab-root *, .ab-root *::before, .ab-root *::after { box-sizing: border-box; }
/* :where() keeps the reset at zero specificity. A plain ".ab-root figure"
   selector is (0,1,1) and silently outranks every (0,1,0) block class below —
   which is what was killing ".ab-pullquote" auto-centring and the bottom
   margin on figures inside masonry columns. */
.ab-root :where(img) { max-width: 100%; }
.ab-root :where(p, h1, h2, h3, h4, figure, figcaption, blockquote) { margin: 0; }
.ab-root :where(ul, ol) { margin: 0; padding-left: 1.2em; }

/* ---------- structure ---------- */
.ab-canvas { max-width: var(--page-max); margin: 0 auto; padding-inline: var(--ab-pad); }
.ab-bleed { margin-inline: calc(var(--ab-pad) * -1); }
.ab-narrow { max-width: var(--measure); }
.ab-center { max-width: var(--measure); margin-inline: auto; text-align: center; }

.ab-stack { display: flex; flex-direction: column; gap: var(--ab-gap); }
.ab-stack-tight { display: flex; flex-direction: column; gap: calc(var(--ab-gap) * 0.4); }
.ab-stack-loose { display: flex; flex-direction: column; gap: calc(var(--ab-gap) * 2); }
.ab-row { display: flex; flex-direction: row; flex-wrap: wrap; gap: var(--ab-gap); align-items: center; }

.ab-split { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--ab-gap) * 1.5); align-items: center; }
.ab-split-wide-left { display: grid; grid-template-columns: 1.7fr 1fr; gap: calc(var(--ab-gap) * 1.5); align-items: center; }
.ab-split-wide-right { display: grid; grid-template-columns: 1fr 1.7fr; gap: calc(var(--ab-gap) * 1.5); align-items: center; }
.ab-split-top { align-items: start; }

.ab-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--ab-gap); }
.ab-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--ab-gap); }
.ab-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--ab-gap); }
.ab-diptych { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--ab-gap) * 1.5); }
.ab-triptych { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--ab-gap) * 1.25); }

/* Feature photo + supporting thumbnails. First child takes the big cell. */
.ab-mosaic { display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: 1fr; gap: var(--ab-gap); }
.ab-mosaic > :first-child { grid-column: span 2; grid-row: span 2; }
.ab-mosaic-right > :first-child { grid-column: 3 / span 2; grid-row: 1 / span 2; }

.ab-masonry-2 { column-count: 2; column-gap: var(--ab-gap); }
.ab-masonry-3 { column-count: 3; column-gap: var(--ab-gap); }
.ab-masonry-2 > *, .ab-masonry-3 > * { break-inside: avoid; margin: 0 0 var(--ab-gap); display: block; }

/* Horizontally scrollable strip — good for a run of similar shots. */
.ab-filmstrip { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(210px, 34%); gap: var(--ab-gap); overflow-x: auto; padding-bottom: 6px; scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch; }
.ab-filmstrip > * { scroll-snap-align: start; }

/* Loose, overlapping scrapbook cluster. */
.ab-collage { display: flex; flex-wrap: wrap; gap: calc(var(--ab-gap) * 1.5); align-items: flex-start; justify-content: center; padding: calc(var(--ab-gap) * 0.5) 0; }
.ab-collage > * { flex: 1 1 210px; max-width: 330px; }
.ab-collage > :nth-child(2n) { margin-top: calc(var(--ab-gap) * 1.6); }
.ab-collage > :nth-child(3n) { margin-top: calc(var(--ab-gap) * 0.7); }

/* Text laid over a photo. */
.ab-overlay { position: relative; overflow: hidden; border-radius: var(--corner-radius); isolation: isolate; }
.ab-overlay::after { content: ''; position: absolute; inset: 0; background: var(--hero-overlay); pointer-events: none; }
.ab-overlay > .ab-overlay-text { position: absolute; left: 0; right: 0; bottom: 0; z-index: 1; padding: clamp(16px, 4%, 40px); }
.ab-overlay-text { color: var(--text-color); }

/* ---------- media ---------- */
.ab-photo {
  width: 100%;
  /* Required: prepareBlockHtml() sets width/height attributes for CLS, and
     without this their presentational height hint pins and squashes the img. */
  height: auto;
  display: block;
  border-radius: var(--corner-radius);
  background: var(--surface-color);
  object-fit: cover;
  cursor: zoom-in;
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.35s ease;
}
.ab-photo-square { aspect-ratio: 1 / 1; }
.ab-photo-portrait { aspect-ratio: 3 / 4; }
.ab-photo-landscape { aspect-ratio: 4 / 3; }
.ab-photo-wide { aspect-ratio: 16 / 9; }
.ab-photo-tall { aspect-ratio: 2 / 3; }
.ab-photo-cinematic { aspect-ratio: 21 / 9; }
.ab-photo-fill { height: 100%; min-height: 100%; }

.ab-photo-frame { background: #fbf9f4; padding: 10px 10px 34px; border-radius: 3px; box-shadow: var(--shadow-lift); }
.ab-photo-round { border-radius: 999px; aspect-ratio: 1 / 1; }
.ab-photo-shadow { box-shadow: var(--shadow-lift); }
.ab-photo-tilt-l { transform: rotate(-2.2deg); }
.ab-photo-tilt-r { transform: rotate(1.8deg); }
.ab-photo-zoom:hover { transform: scale(1.03); }

/* Taped-down scrapbook photo. Wrap an .ab-photo in this. */
.ab-tape { position: relative; display: block; }
.ab-tape::before {
  content: ''; position: absolute; top: -9px; left: 50%; width: 86px; height: 22px;
  transform: translateX(-50%) rotate(-1.5deg);
  background: var(--accent-soft); border: 1px solid var(--border-color);
  opacity: 0.85; z-index: 2;
}

.ab-figure { display: flex; flex-direction: column; gap: 8px; }

/* ---------- type ---------- */
.ab-eyebrow { text-transform: uppercase; letter-spacing: 0.18em; color: var(--accent-color); font-size: 12px; font-weight: 600; }
.ab-display { font-family: var(--font-heading); font-size: clamp(38px, 8vw, 96px); line-height: 0.98; letter-spacing: -0.02em; font-weight: 600; }
.ab-headline { font-family: var(--font-heading); font-size: clamp(27px, 4.6vw, 52px); line-height: 1.06; letter-spacing: -0.015em; font-weight: 600; }
.ab-subhead { font-family: var(--font-heading); font-size: clamp(19px, 2.4vw, 27px); line-height: 1.2; font-weight: 500; }
.ab-subtitle { font-size: clamp(15px, 1.6vw, 19px); color: var(--text-soft); max-width: var(--measure); }
.ab-lead { font-size: clamp(16px, 1.7vw, 20px); line-height: 1.55; max-width: var(--measure); }
.ab-blurb { color: var(--text-soft); max-width: var(--measure); }
.ab-quote { font-family: var(--font-heading); font-style: italic; font-size: clamp(17px, 2vw, 22px); line-height: 1.4; border-left: 3px solid var(--accent-color); padding-left: var(--ab-gap); }
.ab-pullquote { font-family: var(--font-heading); font-style: italic; font-size: clamp(21px, 3.2vw, 38px); line-height: 1.25; text-align: center; max-width: 22ch; margin-inline: auto; }
.ab-caption { font-size: 12.5px; color: var(--text-soft); letter-spacing: 0.01em; }
.ab-badge { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; font-weight: 600; padding: 5px 12px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-color); }
.ab-numeral { font-family: var(--font-heading); font-size: clamp(44px, 7vw, 84px); line-height: 0.85; color: var(--accent-color); opacity: 0.28; letter-spacing: -0.03em; }
.ab-accent { color: var(--accent-color); }

/* ---------- decoration ---------- */
.ab-rule { height: 1px; background: var(--border-color); border: none; }
.ab-rule-accent { height: 2px; width: 56px; background: var(--accent-color); border: none; }
.ab-dots { text-align: center; color: var(--accent-color); letter-spacing: 0.6em; opacity: 0.6; font-size: 13px; }
.ab-card { background: var(--surface-color); border: 1px solid var(--border-color); border-radius: var(--corner-radius); padding: calc(var(--ab-gap) * 1.25); }
.ab-spacer { height: calc(var(--ab-gap) * 2); }

/* ---------- hero ----------
   Applied by AlbumHero to the album's opening block only. Turns whatever
   composition the designer chose into a full-bleed cover: the lead photo fills
   the viewport-height frame instead of honouring its own aspect ratio. */
.ab-root.ab-hero { --ab-gap: calc(var(--spacing) * 1.25); }
/* A definite height, not min-height: with only a minimum, the photo's
   "height: 100%" has no definite parent to resolve against, falls back to its
   intrinsic height, and a 4000x3000 original blows the cover past the viewport. */
.ab-root.ab-hero > .ab-overlay,
.ab-root.ab-hero > * > .ab-overlay { height: min(76vh, 800px); display: flex; border-radius: 0; }
.ab-root.ab-hero .ab-overlay > .ab-photo {
  height: 100%;
  flex: 1;
  border-radius: 0;
  cursor: default;
  aspect-ratio: auto !important;
}
.ab-root.ab-hero .ab-overlay > .ab-overlay-text { padding: clamp(24px, 5vw, 68px); }
.ab-root.ab-hero .ab-overlay::after { background: var(--hero-overlay); }

/* ---------- responsive ---------- */
@media (max-width: 900px) {
  .ab-root .ab-grid-4 { grid-template-columns: repeat(2, 1fr); }
  .ab-root .ab-mosaic { grid-template-columns: repeat(2, 1fr); }
  .ab-root .ab-mosaic > :first-child, .ab-root .ab-mosaic-right > :first-child { grid-column: span 2; grid-row: auto; }
  .ab-root .ab-masonry-3 { column-count: 2; }
  .ab-root .ab-triptych { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 620px) {
  .ab-root .ab-split,
  .ab-root .ab-split-wide-left,
  .ab-root .ab-split-wide-right,
  .ab-root .ab-grid-3,
  .ab-root .ab-grid-4,
  .ab-root .ab-diptych,
  .ab-root .ab-triptych,
  .ab-root .ab-mosaic { display: flex; flex-direction: column; gap: var(--ab-gap); }
  .ab-root .ab-grid-2 { gap: calc(var(--ab-gap) * 0.75); }
  .ab-root .ab-masonry-2, .ab-root .ab-masonry-3 { column-count: 1; }
  .ab-root .ab-collage > * { max-width: none; }
  .ab-root .ab-collage > :nth-child(n) { margin-top: 0; }
  .ab-root .ab-photo-tilt-l, .ab-root .ab-photo-tilt-r { transform: none; }
  .ab-root .ab-filmstrip { grid-auto-columns: minmax(190px, 78%); }
  .ab-root .ab-photo-cinematic { aspect-ratio: 16 / 9; }
}
@media (prefers-reduced-motion: reduce) {
  .ab-root .ab-photo { transition: none; }
  .ab-root .ab-photo-zoom:hover { transform: none; }
}
`

// Every `.ab-*` class the stylesheet above actually defines. The sanitizer
// drops anything else, so an invented class name can never reach the DOM.
export const ALBUM_BLOCK_CLASSES = new Set(
  Array.from(ALBUM_BLOCK_CSS.matchAll(/\.(ab-[a-z0-9-]+)/g), (m) => m[1])
)

export const ALBUM_BLOCK_CATALOG_DOCS = `DESIGN SYSTEM — you compose layouts by combining these pre-built classes. Use ONLY these class names; anything else is stripped before rendering, along with any <style> tag.

STRUCTURE
- ab-stack / ab-stack-tight / ab-stack-loose: vertical column, normal / tight / generous gaps
- ab-row: horizontal wrapping row
- ab-narrow: constrain a text block to a comfortable reading measure
- ab-center: centered, measure-constrained, centered text
- ab-bleed: let a block run edge-to-edge past the section's side padding (great for one dramatic photo)
- ab-split / ab-split-wide-left / ab-split-wide-right: two columns, even or 63/37 weighted either way — the workhorse for pairing prose with a photo. Add ab-split-top to top-align instead of center.
- ab-grid-2 / ab-grid-3 / ab-grid-4: even grid with that many columns
- ab-diptych / ab-triptych: 2 or 3 hero-weight photos side by side with extra breathing room
- ab-mosaic (add ab-mosaic-right to flip it): 4-column grid where the FIRST child becomes a large 2x2 feature and the rest tile around it. Give it exactly 5 photos for a perfect fit.
- ab-masonry-2 / ab-masonry-3: column masonry — uneven heights, scrapbook feel, best for many mixed-orientation photos
- ab-filmstrip: horizontally scrolling strip — good for a burst of similar shots
- ab-collage: loose overlapping cluster with staggered offsets; pair with ab-photo-tilt-l/r and ab-photo-frame for a real scrapbook page
- ab-overlay: photo with text laid over its bottom. Structure: <div class="ab-overlay"><img class="ab-photo ab-photo-wide" data-photo-id="12" alt=""><div class="ab-overlay-text"><h2 class="ab-headline">...</h2></div></div>

MEDIA
- ab-photo: required base class on every <img>.
- Aspect (optional): ab-photo-square / ab-photo-portrait / ab-photo-landscape / ab-photo-wide / ab-photo-tall / ab-photo-cinematic. WITH one of these the photo is cropped to fit; WITHOUT one it renders at its own true proportions, uncropped.
  * Inside ab-grid-*, ab-diptych, ab-triptych, ab-mosaic, ab-filmstrip → always add an aspect class so cells line up. Match it to the photos' real orientation (given to you per photo).
  * Inside ab-masonry-*, ab-collage, ab-stack, ab-split → prefer NO aspect class, so nothing is cropped. This is what makes an album feel hand-made rather than templated.
- ab-photo-fill: make a photo fill its grid cell's height (use on the small tiles in ab-mosaic).
- Treatments: ab-photo-frame (white photo-print border), ab-photo-round, ab-photo-shadow, ab-photo-tilt-l / ab-photo-tilt-r (slight rotation), ab-photo-zoom (gentle zoom on hover).
- ab-tape: wrap around a photo to add a piece of tape at the top — scrapbook flourish, use sparingly.
- ab-figure: photo + caption pair. <figure class="ab-figure"><img class="ab-photo" ...><figcaption class="ab-caption">...</figcaption></figure>

TYPE
- ab-display: the biggest type, for a hero title only
- ab-headline: section/chapter headline
- ab-subhead: smaller heading inside a section
- ab-eyebrow: small uppercase accent label above a heading
- ab-subtitle: hero supporting line
- ab-lead: slightly larger opening paragraph
- ab-blurb: body paragraph
- ab-quote: left-ruled pull-quote
- ab-pullquote: large centered quote — a full-width moment, use at most once per chapter
- ab-caption: small caption text
- ab-badge: small pill (a date, a flag, a tag)
- ab-numeral: large faded chapter numeral, e.g. "01" — you write the content
- ab-accent: tint an inline <span> or word with the accent color

DECORATION
- ab-rule (hairline), ab-rule-accent (short accent bar), ab-dots (· · · divider), ab-card (bordered surface panel), ab-spacer (vertical breathing room)

ALLOWED HTML TAGS: div, section, figure, figcaption, img, h1, h2, h3, h4, p, span, blockquote, ul, ol, li, br, em, strong. Nothing else.

PHOTOS: reference them ONLY as <img class="ab-photo ..." data-photo-id="123" alt="short description">. Never write a src attribute — it is resolved for you from the real photo id. Never invent an id you were not given.

Small inline style tweaks are fine for fine-tuning (grid-template-columns, gap, text-align, padding, margin, opacity, max-width, transform: rotate). Keep them tweaks, not redesigns — position/top/left/z-index and url() are stripped.`
