# 1:1 Chat

A PWA with three tabs: 1-on-1 chat (Supabase Auth/Realtime), an **AI Studio** tab that generates/edits interactive HTML widgets via Gemini, and an **Albums** tab that turns uploaded photos into a themed, chapter-based travel-website-style page via Gemini structured output.

## Stack

React + Vite (JS, no TypeScript) · Supabase (Auth, Postgres, Realtime, Storage) · Gemini (`gemini-flash-latest`, called directly client-side with `VITE_GEMINI_API_KEY` — a deliberate accepted trade-off, the key is visible in the bundle) · `vite-plugin-pwa` · Netlify hosting · Leaflet/OpenStreetMap for maps (free, no key) · `framer-motion` · `exifr` for client-side EXIF parsing · inline `style={{}}` everywhere, no CSS framework.

## Setup

1. `npm install`
2. Fill in `.env.local`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_GEMINI_API_KEY`
3. Run these SQL files in the Supabase SQL editor, **in order** (plain SQL, no migration tool — this project just runs files manually):
   - `supabase-auth-setup.sql` — profiles table, auth trigger, base messages RLS
   - `supabase-conversations-setup.sql` — 1:1 conversation pairing
   - `supabase-artifacts-setup.sql` — lets messages carry a shared AI Studio artifact
   - `supabase-albums-setup.sql` — albums/photos tables, storage bucket, RLS (already includes the recursion + shared-photo fixes below — see note)
   - `supabase-albums-visual-overhaul.sql` — adds `location_city`/`location_country`/`location_label` to photos, `theme_preset` to albums
   - `supabase-albums-delete.sql` — adds the missing DELETE policy on `albums` (without it, deleting an album silently affects 0 rows under RLS)
   - `supabase-albums-fix-recursion.sql` and `supabase-albums-fix-shared-photos.sql` are **historical patches** already folded into `supabase-albums-setup.sql` above — only re-run them if upgrading a database that was set up before those fixes landed.
4. `npm run dev`

## Project map

```
src/
  App.jsx                 top-level: auth session, 3 tabs (Chat/AI Studio/Albums), ChatBubble (renders text/artifact/album message types), ChatThread
  supabase.js              configured supabase-js client
  components/
    AuthForm.jsx           email/password sign in/up
    Sidebar.jsx             chat: lists other users, click to open/create a 1:1 conversation
    AIStudio.jsx            Gemini-generated HTML widgets: streamed generation, multi-turn edit history, share-to-chat
    ArtifactFrame.jsx       sandboxed iframe (srcDoc + sandbox="allow-scripts") for rendering artifact HTML
    ArtifactModal.jsx       modal wrapper around ArtifactFrame for chat-shared artifacts
    AlbumsTab.jsx            owner-facing album builder: upload, auto-caption, refine, travel-map toggle, share
    AlbumModal.jsx           full-screen read-only album viewer for chat recipients
    albums/
      AlbumRenderer.jsx      top-level album page: Hero -> ChapterFilterBar -> JourneyMap -> ChapterSection[] -> PhotoLightbox
      AlbumHero.jsx          full-bleed cover block + stat ribbon
      AlbumBlock.jsx         renders one sanitized block of album HTML inline; delegates photo click/Enter to the lightbox
      blockCatalog.js        THE DESIGN SYSTEM: ALBUM_BLOCK_CSS + the prompt-facing docs + the class allowlist, all from one source
      PhotoLightbox.jsx      full-screen photo viewer, arrow-key/click paging across the whole album
      ChapterFilterBar.jsx   sticky horizontally-scrollable chapter tabs, auto-scrolls to the active one
      ChapterSection.jsx     one chapter: React-owned header (number/title/date) above the authored body block
      JourneyMap.jsx         dark map, custom pulsing pins, dashed route, click-pin-to-scroll
      MapCard.jsx            simpler owner-only map (used by AlbumsTab's "Travel Map" toggle)
      mapTiles.js            shared dark/light tile URL config
      chapterScroll.js       scrollToChapter(chapterId) — shared by map clicks + filter tabs
      motion.js              shared framer-motion primitives (revealOnScroll, stagger, hoverLift, pinPulse)
      themeVars.js           theme object -> CSS custom properties (incl. derived soft/border/shadow tints)
  lib/
    conversations.js         getOrCreateConversation(userIdA, userIdB)
    gemini.js                 AI Studio's Gemini client: streamGenerateArtifact (SSE, freeform <artifact>/<edits> tag parsing)
    geminiFetch.js            fetchGeminiWithFallback() — shared caller, retries a 429 against other model ids for fresh quota
    geminiAlbumLayout.js     generateAlbumDesign() — two-phase album generation (see below)
    albumComposer.js         deterministic layout composer — the fallback AND the "no photo left behind" repair
    albumBlockHtml.js        sanitizeBlockHtml() (the security boundary) + prepareBlockHtml() (render-time srcs/aspect normalisation)
    geminiCaption.js         generateCaption() — Gemini vision call for auto-captioning a photo
    albumThemePresets.js     10 hand-designed theme presets + resolveTheme(presetId, tuning)
    albumClustering.js       clusterPhotosIntoChapters() — deterministic, client-side location clustering
    albums.js                 Supabase CRUD for albums/photos/storage (incl. deleteAlbum/renameAlbum)
    geocode.js                 reverseGeocode() / reverseGeocodeStructured() via free OSM Nominatim
    exif.js                    extractExif() via exifr — GPS/timestamp/dimensions from a File
    useIsMobile.js             matchMedia-based responsive hook (768px breakpoint)
```

## Key architectural decisions (so you don't have to rediscover them)

- **Chat is strictly 1:1**, single-owner albums/artifacts shared into a conversation — no group chat, no multi-collaborator albums.
- **Albums are "blueprints + freedom"**: `blockCatalog.js` defines a fixed vocabulary of CSS block classes; Gemini composes *those* into HTML rather than inventing a design system per album. That one file is the single source of truth — the class allowlist the sanitizer enforces is regex-parsed straight back out of the stylesheet, so the CSS, the prompt docs, and the allowlist cannot drift apart. Photo-to-chapter clustering stays deterministic client-side code (`albumClustering.js`), because LLMs are unreliable at precise geo-clustering math.
- **Album generation is two-phase, not one call.** Phase 1 is one small "art direction" call (theme, album title, per-chapter title/blurb/layout brief). Phase 2 fans out to one call per chapter plus the hero, run in parallel. A single call authoring HTML for 8 chapters runs long, degrades badly toward the end, and risks truncating the entire album; fanning out also isolates failure to one chapter. Every failure path falls back to `albumComposer.js`, so generation never leaves the user with nothing — even with no API key, an album still builds and looks intentional.
- **Incremental edits reuse unchanged work verbatim.** A chapter is only regenerated if its photo set or its art direction changed; a *scoped* refine (target photo or chapter) skips phase 1 entirely and touches only that chapter. This is what makes edits fast and stops small tweaks from redesigning the whole album.
- **Album blocks render inline in the React tree, NOT in sandboxed iframes** — so `sanitizeBlockHtml()` in `albumBlockHtml.js` is the security boundary, allowlisted on tags, attributes, class names *and* CSS properties. This was a deliberate trade: an iframe per block makes a genuinely good album impossible (no full-bleed hero, no shared lightbox, no cross-block scroll choreography, and a fresh webfont download per chapter). **AI Studio artifacts still use the iframe sandbox and must** — those are arbitrary script-bearing HTML; album blocks are not.
- **CSS lives inside JS template literals** (`ALBUM_BLOCK_CSS`, JourneyMap's pin styles). Never put a backtick in a CSS comment there — it terminates the literal and the build fails with a confusing "Expected a semicolon" parse error.
- **RLS gotcha already hit twice**: a policy on table A that subqueries table B, whose own policy subqueries table A back, causes "infinite recursion detected in policy for relation X" in Postgres — even across INSERT vs SELECT policies. Fixed both times with a `SECURITY DEFINER` helper function (`owns_album`, `can_view_album` in `supabase-albums-setup.sql`) that bypasses RLS internally instead of a direct subquery. If you add new cross-table policies, watch for this.
- **Storage is private**, accessed only via `createSignedUrls` (1hr expiry) — never public URLs.
- **`albums.layout_version`** gates old vs. new album shape — `AlbumRenderer` shows a "needs rebuild" message if `layout_version < 2` instead of crashing on the old flat-`blocks[]` shape (pre visual-overhaul). No migration path was built; old dev-data albums just get rebuilt via the Refine flow or deleted.
- **Mobile responsiveness** is done via a `useIsMobile()` hook + conditional inline styles (flex-direction switches, stacked panels), not CSS media queries — consistent with the no-framework, inline-style approach used everywhere.

## Future ideas (not implemented)

- **Zero-friction "Guest Mode" via QR codes** — for events like weddings/baby showers/graduations, app downloads kill participation. Generate a QR code per album; scanning it opens a lightweight no-login web view where anyone can upload photos directly. The existing client-side EXIF extractor still places their shots on the timeline/map automatically.
- **Social/engagement features** — possible direction toward more of a social-media feel: a "who took this photo?" guessing game, reactions/comments on individual photos, tagging people in photos, activity feed, etc. Guest Mode above would likely need to land first as the foundation (non-owner participation) before these make sense. No architecture decided yet — evaluate whether this pushes albums past the "single-owner" model when picked up.
