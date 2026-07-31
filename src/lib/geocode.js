// Free reverse geocoding via OpenStreetMap's Nominatim (no API key), consistent
// with the Leaflet/OSM map already used elsewhere. Never throws — a failed
// lookup just means no location context, not an error.
async function fetchNominatimAddress(lat, lon) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14&accept-language=en`
  )
  if (!res.ok) return null

  const data = await res.json()
  return { address: data?.address ?? null, displayName: data?.display_name ?? null }
}

// {city, country, label} — used for chapter clustering + stat computation,
// where city/country need to stay as discrete fields rather than a
// pre-flattened string.
export async function reverseGeocodeStructured(lat, lon) {
  try {
    const result = await fetchNominatimAddress(lat, lon)
    if (!result) return { city: null, country: null, label: null }

    const { address, displayName } = result
    if (!address) return { city: null, country: null, label: displayName }

    const city = address.city || address.town || address.village || null
    const country = address.country || null
    const label = [address.attraction || address.neighbourhood || address.suburb, city, country]
      .filter(Boolean)
      .join(', ')

    return { city, country, label: label || displayName }
  } catch {
    return { city: null, country: null, label: null }
  }
}

// Flattened string only — used by the auto-caption vision prompt, which just
// wants a human-readable location fragment.
export async function reverseGeocode(lat, lon) {
  const { label } = await reverseGeocodeStructured(lat, lon)
  return label
}
