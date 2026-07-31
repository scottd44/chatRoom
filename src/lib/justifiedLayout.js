// Classic Flickr-style justified layout: packs photos into rows scaled to a
// target row height using each photo's real aspect ratio, so nothing gets
// cropped into a uniform box. O(n), no dependency.
export function computeJustifiedLayout(photos, containerWidth, opts = {}) {
  const { targetRowHeight = 220, gap = 12, maxRowHeightRatio = 1.4 } = opts

  if (!containerWidth || containerWidth <= 0 || photos.length === 0) return []

  // Photos missing width/height (legacy rows, non-EXIF sources) fall back to
  // a 4:3 assumption rather than collapsing to zero width.
  const withAspect = photos.map((p) => ({
    ...p,
    aspect: p.width && p.height ? p.width / p.height : 4 / 3,
  }))

  const rows = []
  let currentRow = []
  let currentAspectSum = 0

  for (const photo of withAspect) {
    currentRow.push(photo)
    currentAspectSum += photo.aspect

    const naiveRowWidth = currentAspectSum * targetRowHeight
    const totalGap = gap * (currentRow.length - 1)

    if (naiveRowWidth + totalGap >= containerWidth) {
      const availableWidth = containerWidth - totalGap
      const rowHeight = availableWidth / currentAspectSum
      rows.push(
        currentRow.map((p) => ({ ...p, renderWidth: p.aspect * rowHeight, renderHeight: rowHeight }))
      )
      currentRow = []
      currentAspectSum = 0
    }
  }

  if (currentRow.length > 0) {
    const totalGap = gap * (currentRow.length - 1)
    const naiveWidth = currentAspectSum * targetRowHeight
    const rowHeight =
      naiveWidth + totalGap <= containerWidth
        ? targetRowHeight
        : Math.min(targetRowHeight, (containerWidth - totalGap) / currentAspectSum)
    const cappedHeight = Math.min(rowHeight, targetRowHeight * maxRowHeightRatio)
    rows.push(
      currentRow.map((p) => ({ ...p, renderWidth: p.aspect * cappedHeight, renderHeight: cappedHeight }))
    )
  }

  return rows
}
