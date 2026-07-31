import { THEME_PRESET_IDS } from './albumThemePresets'

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY
const GEMINI_GENERATE_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent'

const WARM_COOL_BIAS = ['warmer', 'neutral', 'cooler']

const SYSTEM_INSTRUCTION = `You are a creative director for a photo album app. You never write HTML, CSS, or JS,
and you never invent raw colors — you only classify.

You are given a set of pre-computed location "chapters" (each already has a stable chapterId, a
locationLabel, a dateRange, and the photoIds that belong to it — this grouping is fixed, computed
deterministically, and must NOT be changed) plus overall stats (city/country/photo counts, date range) and
the user's instruction. Your job:

1. Pick the single best-fitting theme preset id for the whole album's vibe from the given enum (e.g. an
   editorial dark/gold preset for a sophisticated city trip, a soft pastel preset for a baby shower, a warm
   film preset for a nostalgic road trip, a vibrant tropical preset for a beach trip, etc).
2. Optionally nudge the preset's accent color with a small hue shift (-30 to 30) and a warm/cool bias — keep
   this subtle, it's a tuning knob, not a redesign.
3. Write hero copy: a short uppercase eyebrow (e.g. "SPRING 2026 · EUROPE"), a headline (required, evocative
   but not overwrought), an optional one-line subtitle, and pick a heroPhotoId (any photo id from any
   chapter — prefer a striking, landscape-oriented one).
4. For EVERY chapterId given to you, write a short title (usually the locationLabel or a lightly stylized
   version of it), an optional one-sentence blurb, a flagEmoji if the country is identifiable, and
   optionally pick one featuredPhotoId from that chapter's own photoIds to display larger. You may also add
   a short quote (a caption-style line, optionally tied to one photo id from that chapter) if it fits.

Rules:
- Reference photos and chapters ONLY by the ids given to you. Never invent an id.
- Do not omit any chapterId from your response — every chapter needs at least a title.
- Keep the existing themePreset stable across incremental additions (don't re-theme the whole album for one
  new photo) unless the instruction clearly asks for a redesign (e.g. "change the theme", "make it feel...").
- If a targetPhotoId is given, set featuredPhotoId on whichever chapter contains that photo when the
  instruction implies making it bigger/more prominent.
- If a targetChapterId is given, focus the instruction's effect on that chapter specifically.
- This may be a refinement of an existing album with no new photos — apply the instruction as a targeted
  edit to the existing design rather than starting over, unless it clearly asks for a full redesign.`

const albumDesignSchema = {
  type: 'OBJECT',
  properties: {
    themePreset: { type: 'STRING', enum: THEME_PRESET_IDS },
    themeTuning: {
      type: 'OBJECT',
      properties: {
        accentHueShift: { type: 'INTEGER' },
        warmCoolBias: { type: 'STRING', enum: WARM_COOL_BIAS },
      },
    },
    hero: {
      type: 'OBJECT',
      properties: {
        eyebrow: { type: 'STRING' },
        headline: { type: 'STRING' },
        subtitle: { type: 'STRING' },
        heroPhotoId: { type: 'INTEGER' },
      },
      required: ['headline'],
    },
    chapters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          chapterId: { type: 'STRING' },
          flagEmoji: { type: 'STRING' },
          title: { type: 'STRING' },
          blurb: { type: 'STRING' },
          featuredPhotoId: { type: 'INTEGER' },
          quote: {
            type: 'OBJECT',
            properties: {
              text: { type: 'STRING' },
              photoId: { type: 'INTEGER' },
            },
          },
        },
        required: ['chapterId', 'title'],
      },
    },
  },
  required: ['themePreset', 'hero', 'chapters'],
}

function sanitizeThemePreset(parsed) {
  const themePreset = THEME_PRESET_IDS.includes(parsed?.themePreset) ? parsed.themePreset : 'editorialDarkGold'
  const tuning = parsed?.themeTuning ?? {}
  const accentHueShift =
    typeof tuning.accentHueShift === 'number' ? Math.max(-30, Math.min(30, tuning.accentHueShift)) : 0
  const warmCoolBias = WARM_COOL_BIAS.includes(tuning.warmCoolBias) ? tuning.warmCoolBias : 'neutral'
  return { themePreset, themeTuning: { accentHueShift, warmCoolBias } }
}

function pickFallbackHeroPhotoId(photos) {
  const landscapeish = photos.find((p) => !p.width || !p.height || p.width >= p.height)
  return (landscapeish ?? photos[0])?.id
}

function sanitizeHero(parsed, photos) {
  const validIds = new Set(photos.map((p) => p.id))
  const hero = parsed?.hero ?? {}
  const heroPhotoId = validIds.has(hero.heroPhotoId) ? hero.heroPhotoId : pickFallbackHeroPhotoId(photos)

  return {
    eyebrow: typeof hero.eyebrow === 'string' ? hero.eyebrow : undefined,
    headline: typeof hero.headline === 'string' && hero.headline.trim() ? hero.headline.trim() : 'Untitled Album',
    subtitle: typeof hero.subtitle === 'string' ? hero.subtitle : undefined,
    heroPhotoId,
  }
}

// Merges Gemini's narrative fields onto the precomputed chapters — never
// trusts Gemini for photoIds/lat/lon/dateRange, and appends a fallback entry
// for any precomputed chapter Gemini omitted so no photo is ever dropped.
function sanitizeChapters(parsed, precomputedChapters, photos) {
  const validIds = new Set(photos.map((p) => p.id))
  const byId = new Map(precomputedChapters.map((c) => [c.chapterId, c]))
  const narrativeById = new Map(
    (Array.isArray(parsed?.chapters) ? parsed.chapters : [])
      .filter((c) => byId.has(c?.chapterId))
      .map((c) => [c.chapterId, c])
  )

  return precomputedChapters.map((chapter) => {
    const narrative = narrativeById.get(chapter.chapterId)
    const photoIdSet = new Set(chapter.photoIds)

    const featuredPhotoId =
      narrative?.featuredPhotoId != null && photoIdSet.has(narrative.featuredPhotoId)
        ? narrative.featuredPhotoId
        : undefined

    const quote =
      narrative?.quote && typeof narrative.quote.text === 'string'
        ? {
            text: narrative.quote.text,
            photoId: photoIdSet.has(narrative.quote.photoId) ? narrative.quote.photoId : undefined,
          }
        : undefined

    return {
      ...chapter,
      title: typeof narrative?.title === 'string' && narrative.title.trim() ? narrative.title.trim() : chapter.locationLabel,
      blurb: typeof narrative?.blurb === 'string' ? narrative.blurb : undefined,
      flagEmoji: typeof narrative?.flagEmoji === 'string' ? narrative.flagEmoji : undefined,
      featuredPhotoId,
      quote,
    }
  }).filter((chapter) => chapter.photoIds.some((id) => validIds.has(id)))
}

export function sanitizeDesign(parsed, precomputedChapters, photos) {
  const { themePreset, themeTuning } = sanitizeThemePreset(parsed)
  return {
    themePreset,
    themeTuning,
    hero: sanitizeHero(parsed, photos),
    chapters: sanitizeChapters(parsed, precomputedChapters, photos),
  }
}

// chapters: output of clusterPhotosIntoChapters() — the fixed, deterministic grouping
// photos: full current photo rows for the album
// existingDesign: previous {themePreset, themeTuning, hero, chapters} for incremental edits, or null
export async function generateAlbumDesign({
  chapters,
  photos,
  existingDesign,
  instruction,
  targetPhotoId,
  targetChapterId,
}) {
  if (!GEMINI_API_KEY) {
    throw new Error('Missing VITE_GEMINI_API_KEY in your .env.local')
  }

  const chapterIdByPhotoId = new Map()
  for (const chapter of chapters) {
    for (const id of chapter.photoIds) chapterIdByPhotoId.set(id, chapter.chapterId)
  }

  const cityCount = new Set(chapters.map((c) => c.city).filter(Boolean)).size
  const countryCount = new Set(chapters.map((c) => c.country).filter(Boolean)).size
  const dates = chapters.flatMap((c) => [c.dateRange.start, c.dateRange.end]).filter(Boolean)

  const userPrompt = JSON.stringify({
    instruction,
    existingDesign: existingDesign ?? null,
    targetPhotoId: targetPhotoId ?? null,
    targetChapterId: targetChapterId ?? null,
    chapters: chapters.map((c) => ({
      chapterId: c.chapterId,
      locationLabel: c.locationLabel,
      dateRange: c.dateRange,
      photoIds: c.photoIds,
    })),
    photos: photos.map((p) => ({
      id: p.id,
      caption: p.caption,
      takenAt: p.taken_at,
      chapterId: chapterIdByPhotoId.get(p.id) ?? null,
    })),
    stats: {
      cityCount,
      countryCount,
      photoCount: photos.length,
      dateRange: dates.length ? { start: dates.sort()[0], end: dates.sort().at(-1) } : null,
    },
  })

  const response = await fetch(`${GEMINI_GENERATE_ENDPOINT}?key=${GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: albumDesignSchema,
      },
    }),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Gemini design request failed (${response.status}): ${errorText}`)
  }

  const data = await response.json()
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) {
    throw new Error('Gemini returned no design JSON.')
  }

  const parsed = JSON.parse(text)
  return sanitizeDesign(parsed, chapters, photos)
}
