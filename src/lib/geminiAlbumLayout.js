import { THEME_PRESET_IDS } from './albumThemePresets'
import { ALBUM_BLOCK_CATALOG_DOCS } from '../components/albums/blockCatalog'
import { sanitizeBlockHtml, collectPhotoIds } from './albumBlockHtml'
import { composeChapterHtml, composeHeroHtml, appendMissingPhotos } from './albumComposer'
import { generateJSON } from './aiText'

// Album generation runs in two phases instead of one monolithic call.
//
// Phase 1 (art direction) is one small, fast call: pick the theme, name the
// album, and write a title + blurb + one-line layout brief per chapter. It sees
// the whole album, so the result is coherent across chapters.
//
// Phase 2 fans out: one call per chapter (plus the hero), run in parallel,
// each seeing only the art direction and its own photos. This is what makes
// the output good — a single call authoring HTML for 8 chapters at once runs
// long, degrades badly toward the end, and risks truncating the whole album.
// Fanning out also means one bad chapter is one bad chapter: it falls back to
// the deterministic composer while every other chapter is unaffected.
//
// Everything is best-effort. A failed phase 1 still produces a complete album
// via albumComposer.js; a failed chapter in phase 2 produces a composed
// chapter. Generation never leaves the user with nothing.

const WARM_COOL_BIAS = ['warmer', 'neutral', 'cooler']
const CHAPTER_CONCURRENCY = 4

const ART_DIRECTION_SYSTEM = `You are the creative director of a high-end photo album. You are NOT writing HTML in this
step — you are setting the direction that a layout designer will execute.

You get pre-computed location "chapters" (grouping is fixed and must not change), each photo's
caption and shape, and the user's instruction. Return:

1. themePreset — the single best-fitting preset id for this album's mood, plus an optional subtle
   accent hue shift / warm-cool bias. A tuning knob, not a redesign.
2. albumTitle — a short, evocative title (2-5 words). Not "My Trip" or "Photo Album"; something
   specific to these places and this moment. albumSubtitle is one quiet supporting line.
3. voice — one sentence describing the writing and design voice for this album, which the layout
   designer will follow (e.g. "spare and wintry, lots of negative space, understated captions").
4. For EVERY chapterId given: a short plain-text title (usually the locationLabel, lightly
   stylized), a flagEmoji if the country is identifiable, a 1-2 sentence blurb in the album's voice,
   and layoutNote — a brief brief for the layout designer describing the arrangement THIS chapter
   should use.

Vary layoutNote meaningfully from chapter to chapter (grid vs. masonry vs. one full-bleed hero shot
vs. collage vs. text-and-photo split) so the finished album has real rhythm. Take the photo count
and orientations into account: three portraits want a different arrangement than twelve mixed shots.

If an existing art direction is supplied, this is an edit. Keep the theme, album title and every
chapter's direction stable, and change only what the instruction asks for — unless the instruction
clearly calls for a redesign ("change the theme", "make it feel...", "redo the layout").`

const LAYOUT_SYSTEM = `You are a front-end designer laying out one section of a photo album. Return a single HTML
fragment as bodyHtml, built from the design system below. Nothing about this should look
templated — compose it for these specific photos.

${ALBUM_BLOCK_CATALOG_DOCS}

Rules:
- Use EVERY photo id you are given, exactly once. Never invent an id you were not given.
- Follow the art direction's voice and this section's layout brief.
- For a chapter: its title, number and date are ALREADY rendered as a section header directly above
  your fragment. Do not repeat the title as a heading — start from the prose.
- Weave the narrative text through the layout — a blurb early, maybe a pull-quote or a subhead
  partway down — rather than stacking all the text above all the photos.
- Photo captions are given to you: use them as figcaption text or as a pull-quote where they earn
  it, and put a short description in every img's alt.
- Choose aspect classes from each photo's real orientation so nothing is stretched or beheaded, and
  leave photos uncropped (no aspect class) in masonry/collage/stack layouts.
- Return only the fragment. No <html>, <body>, or <style>.`

const themeTuningSchema = {
  type: 'OBJECT',
  properties: {
    accentHueShift: { type: 'INTEGER' },
    warmCoolBias: { type: 'STRING', enum: WARM_COOL_BIAS },
  },
}

const artDirectionSchema = {
  type: 'OBJECT',
  properties: {
    themePreset: { type: 'STRING', enum: THEME_PRESET_IDS },
    themeTuning: themeTuningSchema,
    albumTitle: { type: 'STRING' },
    albumSubtitle: { type: 'STRING' },
    voice: { type: 'STRING' },
    chapters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          chapterId: { type: 'STRING' },
          title: { type: 'STRING' },
          flagEmoji: { type: 'STRING' },
          blurb: { type: 'STRING' },
          layoutNote: { type: 'STRING' },
        },
        required: ['chapterId', 'title'],
      },
    },
  },
  required: ['themePreset', 'albumTitle', 'chapters'],
}

const bodyHtmlSchema = {
  type: 'OBJECT',
  properties: { bodyHtml: { type: 'STRING' } },
  required: ['bodyHtml'],
}

async function callGemini({ system, user, schema, retries = 1 }) {
  let lastError
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await generateJSON({ system, user, schema })
    } catch (err) {
      // A truncated or malformed body is worth one more roll of the dice; a
      // missing key or a hard API error is not, and generateJSON has already
      // tried every model/provider fallback.
      lastError = err
    }
  }
  throw lastError
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length)
  let cursor = 0

  async function run() {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await worker(items[index], index)
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
  return results
}

function orientationOf(photo) {
  if (!photo?.width || !photo?.height) return 'unknown'
  const ratio = photo.width / photo.height
  if (ratio > 1.15) return 'landscape'
  if (ratio < 0.87) return 'portrait'
  return 'square'
}

function photoPayload(photo) {
  return {
    id: photo.id,
    caption: photo.caption || null,
    orientation: orientationOf(photo),
    width: photo.width ?? null,
    height: photo.height ?? null,
    takenAt: photo.taken_at ?? null,
  }
}

// ---------------------------------------------------------------------------
// Phase 1 — art direction
// ---------------------------------------------------------------------------

function sanitizeArtDirection(parsed, chapters, albumName) {
  const themePreset = THEME_PRESET_IDS.includes(parsed?.themePreset) ? parsed.themePreset : 'editorialDarkGold'
  const tuning = parsed?.themeTuning ?? {}
  const accentHueShift =
    typeof tuning.accentHueShift === 'number' ? Math.max(-30, Math.min(30, tuning.accentHueShift)) : 0
  const warmCoolBias = WARM_COOL_BIAS.includes(tuning.warmCoolBias) ? tuning.warmCoolBias : 'neutral'

  const byId = new Map(
    (Array.isArray(parsed?.chapters) ? parsed.chapters : [])
      .filter((c) => c && typeof c.chapterId === 'string')
      .map((c) => [c.chapterId, c])
  )

  const text = (value, fallback = '') =>
    typeof value === 'string' && value.trim() ? value.trim() : fallback

  return {
    themePreset,
    themeTuning: { accentHueShift, warmCoolBias },
    albumTitle: text(parsed?.albumTitle, albumName || 'Untitled Album'),
    albumSubtitle: text(parsed?.albumSubtitle),
    voice: text(parsed?.voice),
    // Keyed by the precomputed chapters, never by Gemini's list, so an omitted
    // or hallucinated chapterId can't add or drop a chapter.
    chapters: chapters.map((chapter) => {
      const c = byId.get(chapter.chapterId)
      return {
        chapterId: chapter.chapterId,
        title: text(c?.title, chapter.locationLabel),
        flagEmoji: text(c?.flagEmoji) || undefined,
        blurb: text(c?.blurb),
        layoutNote: text(c?.layoutNote),
      }
    }),
  }
}

function fallbackArtDirection(chapters, albumName) {
  return {
    themePreset: 'editorialDarkGold',
    themeTuning: { accentHueShift: 0, warmCoolBias: 'neutral' },
    albumTitle: albumName || 'Untitled Album',
    albumSubtitle: '',
    voice: '',
    chapters: chapters.map((chapter) => ({
      chapterId: chapter.chapterId,
      title: chapter.locationLabel,
      flagEmoji: undefined,
      blurb: '',
      layoutNote: '',
    })),
  }
}

async function generateArtDirection({ chapters, photosById, albumName, instruction, existingDesign }) {
  const dates = chapters.flatMap((c) => [c.dateRange?.start, c.dateRange?.end]).filter(Boolean).sort()

  const user = JSON.stringify({
    albumName,
    instruction,
    existingArtDirection: existingDesign
      ? {
          themePreset: existingDesign.themePreset,
          themeTuning: existingDesign.themeTuning,
          albumTitle: existingDesign.albumTitle,
          albumSubtitle: existingDesign.albumSubtitle,
          voice: existingDesign.voice,
          chapters: (existingDesign.chapters ?? []).map((c) => ({
            chapterId: c.chapterId,
            title: c.title,
            flagEmoji: c.flagEmoji,
            blurb: c.blurb,
            layoutNote: c.layoutNote,
          })),
        }
      : null,
    stats: {
      cityCount: new Set(chapters.map((c) => c.city).filter(Boolean)).size,
      countryCount: new Set(chapters.map((c) => c.country).filter(Boolean)).size,
      photoCount: Object.keys(photosById).length,
      dateRange: dates.length ? { start: dates[0], end: dates.at(-1) } : null,
    },
    chapters: chapters.map((c) => ({
      chapterId: c.chapterId,
      locationLabel: c.locationLabel,
      city: c.city,
      country: c.country,
      dateRange: c.dateRange,
      photoCount: c.photoIds.length,
      photos: c.photoIds.map((id) => photoPayload(photosById[id])).filter(Boolean),
    })),
  })

  const parsed = await callGemini({ system: ART_DIRECTION_SYSTEM, user, schema: artDirectionSchema })
  return sanitizeArtDirection(parsed, chapters, albumName)
}

// ---------------------------------------------------------------------------
// Phase 2 — per-section HTML
// ---------------------------------------------------------------------------

// Guarantees the stored HTML references every photo in the section exactly
// once: unreferenced photos are appended in a composed block, and duplicate
// references are left alone (a photo repeating is a design choice, a photo
// disappearing is data loss).
function repairCoverage(html, sectionPhotos, variant) {
  const referenced = new Set(collectPhotoIds(html).map(String))
  const missing = sectionPhotos.filter((p) => !referenced.has(String(p.id)))
  return appendMissingPhotos(html, missing, variant)
}

async function generateChapterHtml({ chapter, direction, artDirection, chapterPhotos, instruction, index }) {
  const user = JSON.stringify({
    artDirection: {
      albumTitle: artDirection.albumTitle,
      voice: artDirection.voice,
      themePreset: artDirection.themePreset,
    },
    section: {
      kind: 'chapter',
      title: direction.title,
      blurb: direction.blurb,
      layoutBrief: direction.layoutNote,
      dateRange: chapter.dateRange,
      locationLabel: chapter.locationLabel,
      positionInAlbum: index + 1,
    },
    instruction: instruction || null,
    photos: chapterPhotos.map(photoPayload),
  })

  const parsed = await callGemini({ system: LAYOUT_SYSTEM, user, schema: bodyHtmlSchema })
  return sanitizeBlockHtml(parsed?.bodyHtml, new Set(chapterPhotos.map((p) => String(p.id))))
}

async function generateHeroHtml({ artDirection, photos, instruction }) {
  // The hero gets a curated shortlist rather than every photo — it should be
  // choosing between a handful of strong candidates, not scanning 200 ids.
  const candidates = photos.slice(0, 24)

  const user = JSON.stringify({
    artDirection: {
      albumTitle: artDirection.albumTitle,
      albumSubtitle: artDirection.albumSubtitle,
      voice: artDirection.voice,
      themePreset: artDirection.themePreset,
    },
    section: {
      kind: 'hero',
      brief:
        'The opening of the album. Lead with one strong full-bleed image using ab-overlay with the ' +
        'album title laid over it (ab-display), or a bold asymmetric split. Use only 1-3 photos — ' +
        'this is an opening statement, not a gallery. Do not use every photo listed.',
    },
    instruction: instruction || null,
    photos: candidates.map(photoPayload),
  })

  const parsed = await callGemini({ system: LAYOUT_SYSTEM, user, schema: bodyHtmlSchema })
  // No coverage repair here: the hero is meant to be selective.
  return sanitizeBlockHtml(parsed?.bodyHtml, new Set(candidates.map((p) => String(p.id))))
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

function sameIdSet(a = [], b = []) {
  if (a.length !== b.length) return false
  const setB = new Set(b.map(String))
  return a.every((id) => setB.has(String(id)))
}

// chapters:      output of clusterPhotosIntoChapters() — the fixed grouping
// photos:        full current photo rows for the album
// existingDesign: previous design for incremental edits, or null
// targetChapterId / targetPhotoId: scope a refinement to one chapter
// onProgress:    (message) => void, for live status in the UI
export async function generateAlbumDesign({
  chapters,
  photos,
  albumName,
  existingDesign,
  instruction,
  targetPhotoId,
  targetChapterId,
  onProgress = () => {},
}) {
  const photosById = Object.fromEntries(photos.map((p) => [p.id, p]))
  const existingChapterById = new Map((existingDesign?.chapters ?? []).map((c) => [c.chapterId, c]))

  // A photo-targeted refinement is a chapter-targeted one for whichever
  // chapter owns that photo.
  const scopedChapterId =
    targetChapterId ??
    (targetPhotoId != null
      ? chapters.find((c) => c.photoIds.some((id) => String(id) === String(targetPhotoId)))?.chapterId
      : null)

  let artDirection
  let warning = ''

  if (scopedChapterId && existingDesign) {
    // Targeted edit: don't re-run art direction at all. Reusing it verbatim is
    // what keeps the theme and every other chapter byte-identical.
    artDirection = {
      themePreset: existingDesign.themePreset,
      themeTuning: existingDesign.themeTuning,
      albumTitle: existingDesign.albumTitle,
      albumSubtitle: existingDesign.albumSubtitle,
      voice: existingDesign.voice,
      chapters: chapters.map((chapter) => {
        const prev = existingChapterById.get(chapter.chapterId)
        return {
          chapterId: chapter.chapterId,
          title: prev?.title ?? chapter.locationLabel,
          flagEmoji: prev?.flagEmoji,
          blurb: prev?.blurb ?? '',
          layoutNote: prev?.layoutNote ?? '',
        }
      }),
    }
  } else {
    onProgress('Setting the art direction...')
    try {
      artDirection = await generateArtDirection({
        chapters,
        photosById,
        albumName,
        instruction,
        existingDesign,
      })
    } catch (err) {
      console.error('Art direction failed, composing the album deterministically:', err)
      artDirection = fallbackArtDirection(chapters, albumName)
      warning = 'Design AI was unavailable, so this album was laid out automatically. Try Refine again later.'
    }
  }

  const directionById = new Map(artDirection.chapters.map((c) => [c.chapterId, c]))

  // Which sections actually need regenerating. Everything else is reused
  // verbatim — the single biggest factor in both speed and edit stability.
  function chapterNeedsWork(chapter) {
    const prev = existingChapterById.get(chapter.chapterId)
    if (!prev?.bodyHtml) return true
    if (scopedChapterId) return chapter.chapterId === scopedChapterId
    if (!existingDesign) return true
    // Regenerate a chapter whose photo set changed, or whose art direction
    // moved; leave untouched chapters exactly as they were.
    if (!sameIdSet(chapter.photoIds, prev.photoIds)) return true
    const dir = directionById.get(chapter.chapterId)
    return prev.title !== dir?.title || prev.blurb !== dir?.blurb || prev.layoutNote !== dir?.layoutNote
  }

  const work = chapters.map((chapter, index) => ({ chapter, index, needed: chapterNeedsWork(chapter) }))
  const todo = work.filter((w) => w.needed)

  let completed = 0
  const total = todo.length + (scopedChapterId && existingDesign?.hero?.bodyHtml ? 0 : 1)
  const tick = (label) => {
    completed += 1
    onProgress(`Designing ${label} (${completed}/${total})...`)
  }

  const heroPromise = (async () => {
    if (scopedChapterId && existingDesign?.hero?.bodyHtml) return existingDesign.hero
    try {
      const bodyHtml = await generateHeroHtml({ artDirection, photos, instruction })
      tick('the opening')
      if (bodyHtml) return { bodyHtml }
    } catch (err) {
      console.error('Hero layout failed, composing it deterministically:', err)
      tick('the opening')
    }
    return {
      bodyHtml: composeHeroHtml(photos, {
        title: artDirection.albumTitle,
        subtitle: artDirection.albumSubtitle,
      }),
    }
  })()

  const generated = new Map()
  await mapWithConcurrency(todo, CHAPTER_CONCURRENCY, async ({ chapter, index }) => {
    const direction = directionById.get(chapter.chapterId)
    const chapterPhotos = chapter.photoIds.map((id) => photosById[id]).filter(Boolean)

    let bodyHtml = ''
    try {
      bodyHtml = await generateChapterHtml({
        chapter,
        direction,
        artDirection,
        chapterPhotos,
        instruction: scopedChapterId === chapter.chapterId || !existingDesign ? instruction : null,
        index,
      })
    } catch (err) {
      console.error(`Layout failed for chapter "${chapter.chapterId}", composing it deterministically:`, err)
    }

    if (!bodyHtml) bodyHtml = composeChapterHtml(chapter, chapterPhotos, index)
    generated.set(chapter.chapterId, repairCoverage(bodyHtml, chapterPhotos, index))
    tick(direction?.title ?? chapter.locationLabel)
  })

  const hero = await heroPromise

  const finalChapters = chapters.map((chapter, index) => {
    const direction = directionById.get(chapter.chapterId)
    const prev = existingChapterById.get(chapter.chapterId)
    const chapterPhotos = chapter.photoIds.map((id) => photosById[id]).filter(Boolean)
    const bodyHtml =
      generated.get(chapter.chapterId) ??
      // A reused chapter still gets a coverage check: its photo set is
      // unchanged, but a photo could have been deleted out from under it.
      repairCoverage(prev?.bodyHtml ?? composeChapterHtml(chapter, chapterPhotos, index), chapterPhotos, index)

    return {
      ...chapter,
      title: direction?.title ?? chapter.locationLabel,
      flagEmoji: direction?.flagEmoji,
      blurb: direction?.blurb ?? '',
      layoutNote: direction?.layoutNote ?? '',
      bodyHtml,
    }
  })

  return {
    themePreset: artDirection.themePreset,
    themeTuning: artDirection.themeTuning,
    albumTitle: artDirection.albumTitle,
    albumSubtitle: artDirection.albumSubtitle,
    voice: artDirection.voice,
    hero,
    chapters: finalChapters,
    warning,
  }
}
