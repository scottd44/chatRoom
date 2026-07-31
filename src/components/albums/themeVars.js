const CORNER_RADIUS_PX = { none: '0px', small: '4px', medium: '12px', large: '22px', full: '9999px' }
const SPACING_PX = { compact: '12px', comfortable: '20px', spacious: '32px' }

function hexToRgb(hex) {
  const value = hex.replace('#', '')
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  }
}

// Derived tints, so a theme only has to declare four real colors and every
// hairline/muted/soft variant stays in the same family automatically.
function alpha(hex, a) {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

export function themeToCssVars(theme) {
  const { background, surface, accent, text } = theme.palette

  return {
    '--bg-color': background,
    '--surface-color': surface,
    '--accent-color': accent,
    '--text-color': text,
    '--text-soft': alpha(text, 0.68),
    '--border-color': alpha(text, theme.isDark ? 0.14 : 0.12),
    '--accent-soft': alpha(accent, theme.isDark ? 0.18 : 0.14),
    '--font-heading': theme.fontHeading,
    '--font-body': theme.fontBody,
    '--corner-radius': CORNER_RADIUS_PX[theme.cornerRadius] ?? CORNER_RADIUS_PX.medium,
    '--spacing': SPACING_PX[theme.spacingDensity] ?? SPACING_PX.comfortable,
    '--measure': '64ch',
    '--page-max': '1220px',
    '--shadow-soft': theme.isDark
      ? '0 2px 10px rgba(0, 0, 0, 0.45)'
      : '0 2px 10px rgba(15, 23, 42, 0.08)',
    '--shadow-lift': theme.isDark
      ? '0 18px 44px rgba(0, 0, 0, 0.55), 0 4px 12px rgba(0, 0, 0, 0.35)'
      : '0 18px 44px rgba(15, 23, 42, 0.16), 0 4px 12px rgba(15, 23, 42, 0.08)',
    '--hero-overlay': theme.heroOverlay ?? 'linear-gradient(to top, rgba(0,0,0,0.85), transparent 62%)',
  }
}
