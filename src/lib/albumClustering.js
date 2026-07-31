const DAY_MS = 24 * 60 * 60 * 1000
const CHAPTER_SPLIT_GAP_DAYS = 30

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'chapter'
}

function uniqueSlug(base, used) {
  let slug = base
  let n = 2
  while (used.has(slug)) {
    slug = `${base}-${n}`
    n += 1
  }
  used.add(slug)
  return slug
}

function centroid(photos) {
  const withCoords = photos.filter((p) => p.latitude != null && p.longitude != null)
  if (withCoords.length === 0) return { lat: null, lon: null }
  const lat = withCoords.reduce((sum, p) => sum + p.latitude, 0) / withCoords.length
  const lon = withCoords.reduce((sum, p) => sum + p.longitude, 0) / withCoords.length
  return { lat, lon }
}

function dateRangeOf(photos) {
  const times = photos
    .map((p) => p.taken_at)
    .filter(Boolean)
    .map((t) => new Date(t).getTime())
  if (times.length === 0) return { start: null, end: null }
  return { start: new Date(Math.min(...times)).toISOString(), end: new Date(Math.max(...times)).toISOString() }
}

function splitOnGap(photos) {
  const withDates = photos.filter((p) => p.taken_at)
  if (withDates.length < 2) return [photos]

  const sorted = [...withDates].sort((a, b) => new Date(a.taken_at) - new Date(b.taken_at))
  const groups = [[sorted[0]]]

  for (let i = 1; i < sorted.length; i++) {
    const prevTime = new Date(sorted[i - 1].taken_at).getTime()
    const time = new Date(sorted[i].taken_at).getTime()
    if (time - prevTime > CHAPTER_SPLIT_GAP_DAYS * DAY_MS) {
      groups.push([])
    }
    groups[groups.length - 1].push(sorted[i])
  }

  const undated = photos.filter((p) => !p.taken_at)
  if (undated.length > 0) groups[0].push(...undated)

  return groups.length > 1 ? groups : [photos]
}

// photos: rows from listPhotos() — id, caption, taken_at, latitude, longitude,
// location_city, location_country, location_label
export function clusterPhotosIntoChapters(photos) {
  const geo = photos.filter((p) => p.latitude != null && p.longitude != null)
  const nonGeo = photos.filter((p) => p.latitude == null || p.longitude == null)

  const groupKey = (p) => {
    if (p.location_city) return `city:${p.location_city}`
    if (p.location_country) return `country:${p.location_country}`
    return `coord:${p.latitude.toFixed(1)}_${p.longitude.toFixed(1)}`
  }

  const geoGroups = new Map()
  for (const photo of geo) {
    const key = groupKey(photo)
    if (!geoGroups.has(key)) geoGroups.set(key, [])
    geoGroups.get(key).push(photo)
  }

  const usedSlugs = new Set()
  const chapters = []

  for (const groupPhotos of geoGroups.values()) {
    for (const subgroup of splitOnGap(groupPhotos)) {
      const { lat, lon } = centroid(subgroup)
      const locationLabel = subgroup[0].location_label || subgroup[0].location_city || subgroup[0].location_country || 'Unknown location'
      chapters.push({
        chapterId: uniqueSlug(slugify(locationLabel), usedSlugs),
        locationLabel,
        city: subgroup[0].location_city || null,
        country: subgroup[0].location_country || null,
        lat,
        lon,
        dateRange: dateRangeOf(subgroup),
        photoIds: subgroup.map((p) => p.id),
      })
    }
  }

  // Non-geo photos: group by calendar day, or a trailing "Other Photos" chapter.
  const dated = nonGeo.filter((p) => p.taken_at)
  const undated = nonGeo.filter((p) => !p.taken_at)

  const dayGroups = new Map()
  for (const photo of dated) {
    const day = photo.taken_at.slice(0, 10)
    if (!dayGroups.has(day)) dayGroups.set(day, [])
    dayGroups.get(day).push(photo)
  }

  for (const [day, dayPhotos] of dayGroups) {
    chapters.push({
      chapterId: uniqueSlug(slugify(day), usedSlugs),
      locationLabel: new Date(day).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' }),
      city: null,
      country: null,
      lat: null,
      lon: null,
      dateRange: dateRangeOf(dayPhotos),
      photoIds: dayPhotos.map((p) => p.id),
    })
  }

  if (undated.length > 0) {
    chapters.push({
      chapterId: uniqueSlug('other-photos', usedSlugs),
      locationLabel: 'Other Photos',
      city: null,
      country: null,
      lat: null,
      lon: null,
      dateRange: { start: null, end: null },
      photoIds: undated.map((p) => p.id),
    })
  }

  chapters.sort((a, b) => {
    if (a.locationLabel === 'Other Photos') return 1
    if (b.locationLabel === 'Other Photos') return -1
    if (!a.dateRange.start) return 1
    if (!b.dateRange.start) return -1
    return new Date(a.dateRange.start) - new Date(b.dateRange.start)
  })

  return chapters
}
