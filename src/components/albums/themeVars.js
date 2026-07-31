const CORNER_RADIUS_PX = { none: '0px', small: '6px', medium: '14px', large: '24px', full: '9999px' }
const SPACING_PX = { compact: '8px', comfortable: '16px', spacious: '28px' }

export function themeToCssVars(theme) {
  return {
    '--bg-color': theme.palette.background,
    '--surface-color': theme.palette.surface,
    '--accent-color': theme.palette.accent,
    '--text-color': theme.palette.text,
    '--font-heading': theme.fontHeading,
    '--font-body': theme.fontBody,
    '--corner-radius': CORNER_RADIUS_PX[theme.cornerRadius] ?? CORNER_RADIUS_PX.medium,
    '--spacing': SPACING_PX[theme.spacingDensity] ?? SPACING_PX.comfortable,
    '--hero-overlay': theme.heroOverlay ?? 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)',
  }
}
