import exifr from 'exifr'

// Always call this on the original File, before any canvas re-encoding —
// re-encoding strips EXIF. Never throws: most real-world photos (screenshots,
// downloaded images, stripped social exports) have no EXIF/GPS at all, and
// that's the normal case, not an error.
// Decoded dimensions, used when EXIF has none. Worth the decode: the whole
// album layout system keys off real aspect ratios (uncropped photos, majority
// orientation per grid, CLS-free placeholders), and ExifImageWidth/Height are
// absent from most screenshots, downloads and social exports.
async function decodeDimensions(file) {
  try {
    const bitmap = await createImageBitmap(file)
    const { width, height } = bitmap
    bitmap.close?.()
    return { width, height }
  } catch {
    return { width: null, height: null }
  }
}

export async function extractExif(file) {
  let data = null
  try {
    data = await exifr.parse(file, {
      pick: ['DateTimeOriginal', 'ExifImageWidth', 'ExifImageHeight'],
      gps: true,
    })
  } catch {
    // Normal: most real-world photos carry no EXIF at all.
  }

  let width = data?.ExifImageWidth ?? null
  let height = data?.ExifImageHeight ?? null
  if (!width || !height) {
    ;({ width, height } = await decodeDimensions(file))
  }

  return {
    takenAt: data?.DateTimeOriginal ? new Date(data.DateTimeOriginal).toISOString() : null,
    latitude: typeof data?.latitude === 'number' ? data.latitude : null,
    longitude: typeof data?.longitude === 'number' ? data.longitude : null,
    width,
    height,
  }
}
