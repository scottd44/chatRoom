import exifr from 'exifr'

// Always call this on the original File, before any canvas re-encoding —
// re-encoding strips EXIF. Never throws: most real-world photos (screenshots,
// downloaded images, stripped social exports) have no EXIF/GPS at all, and
// that's the normal case, not an error.
export async function extractExif(file) {
  try {
    const data = await exifr.parse(file, {
      pick: ['DateTimeOriginal', 'ExifImageWidth', 'ExifImageHeight'],
      gps: true,
    })

    return {
      takenAt: data?.DateTimeOriginal ? new Date(data.DateTimeOriginal).toISOString() : null,
      latitude: typeof data?.latitude === 'number' ? data.latitude : null,
      longitude: typeof data?.longitude === 'number' ? data.longitude : null,
      width: data?.ExifImageWidth ?? null,
      height: data?.ExifImageHeight ?? null,
    }
  } catch {
    return { takenAt: null, latitude: null, longitude: null, width: null, height: null }
  }
}
