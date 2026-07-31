export const THEME_PRESET_IDS = [
  'editorialDarkGold',
  'softPastel',
  'warmFilm',
  'minimalMono',
  'vibrantTropical',
  'coastalBlue',
  'monoNoir',
  'galleryWhite',
  'duskViolet',
  'sunbleached',
]

export const ALBUM_THEME_PRESETS = {
  editorialDarkGold: {
    palette: { background: '#0b0f14', surface: '#161c24', accent: '#c9a24b', text: '#f4ede1' },
    fontHeading: "'Fraunces', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cornerRadius: 'small',
    spacingDensity: 'comfortable',
    isDark: true,
    mapStyle: 'dark',
    heroOverlay: 'linear-gradient(to top, rgba(11,15,20,0.92), rgba(11,15,20,0.15) 55%, transparent)',
  },
  softPastel: {
    palette: { background: '#fdf6f0', surface: '#ffffff', accent: '#e8a0bf', text: '#4a3b3b' },
    fontHeading: "'Fraunces', Georgia, serif",
    fontBody: "'Work Sans', system-ui, sans-serif",
    cornerRadius: 'large',
    spacingDensity: 'spacious',
    isDark: false,
    mapStyle: 'light',
    heroOverlay: 'linear-gradient(to top, rgba(74,59,59,0.55), rgba(74,59,59,0.05) 55%, transparent)',
  },
  warmFilm: {
    palette: { background: '#2b211b', surface: '#3a2e25', accent: '#d98a3d', text: '#f2e6d8' },
    fontHeading: "'Fraunces', Georgia, serif",
    fontBody: "'Work Sans', system-ui, sans-serif",
    cornerRadius: 'medium',
    spacingDensity: 'comfortable',
    isDark: true,
    mapStyle: 'dark',
    heroOverlay: 'linear-gradient(to top, rgba(43,33,27,0.9), rgba(43,33,27,0.15) 55%, transparent)',
  },
  minimalMono: {
    palette: { background: '#ffffff', surface: '#f5f5f4', accent: '#18181b', text: '#18181b' },
    fontHeading: "'Fraunces', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cornerRadius: 'none',
    spacingDensity: 'compact',
    isDark: false,
    mapStyle: 'light',
    heroOverlay: 'linear-gradient(to top, rgba(24,24,27,0.6), rgba(24,24,27,0.05) 55%, transparent)',
  },
  vibrantTropical: {
    palette: { background: '#022c2e', surface: '#053b3d', accent: '#ff8a3d', text: '#eafffb' },
    fontHeading: "'Playfair Display', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cornerRadius: 'large',
    spacingDensity: 'comfortable',
    isDark: true,
    mapStyle: 'dark',
    heroOverlay: 'linear-gradient(to top, rgba(2,44,46,0.92), rgba(2,44,46,0.15) 55%, transparent)',
  },
  coastalBlue: {
    palette: { background: '#0e1f2b', surface: '#152c3c', accent: '#7fb8d1', text: '#eaf3f7' },
    fontHeading: "'Playfair Display', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cornerRadius: 'medium',
    spacingDensity: 'comfortable',
    isDark: true,
    mapStyle: 'dark',
    heroOverlay: 'linear-gradient(to top, rgba(14,31,43,0.92), rgba(14,31,43,0.15) 55%, transparent)',
  },
  monoNoir: {
    palette: { background: '#111114', surface: '#1c1c20', accent: '#9a9a9a', text: '#eaeaea' },
    fontHeading: "'Fraunces', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cornerRadius: 'small',
    spacingDensity: 'compact',
    isDark: true,
    mapStyle: 'dark',
    heroOverlay: 'linear-gradient(to top, rgba(17,17,20,0.92), rgba(17,17,20,0.15) 55%, transparent)',
  },
  // Museum wall: paper-white, enormous serif display type, sharp corners.
  galleryWhite: {
    palette: { background: '#faf9f7', surface: '#efece7', accent: '#8a7355', text: '#1c1a17' },
    fontHeading: "'Cormorant Garamond', Georgia, serif",
    fontBody: "'DM Sans', system-ui, sans-serif",
    cornerRadius: 'none',
    spacingDensity: 'spacious',
    isDark: false,
    mapStyle: 'light',
    heroOverlay: 'linear-gradient(to top, rgba(28,26,23,0.72), rgba(28,26,23,0.08) 58%, transparent)',
  },
  duskViolet: {
    palette: { background: '#15111f', surface: '#211a30', accent: '#b39ddb', text: '#efe9f7' },
    fontHeading: "'Space Grotesk', system-ui, sans-serif",
    fontBody: "'DM Sans', system-ui, sans-serif",
    cornerRadius: 'large',
    spacingDensity: 'comfortable',
    isDark: true,
    mapStyle: 'dark',
    heroOverlay: 'linear-gradient(to top, rgba(21,17,31,0.93), rgba(21,17,31,0.15) 58%, transparent)',
  },
  // Faded summer print: warm paper, low contrast, generous spacing.
  sunbleached: {
    palette: { background: '#fbf3e7', surface: '#f3e6d2', accent: '#c96f4a', text: '#463527' },
    fontHeading: "'Cormorant Garamond', Georgia, serif",
    fontBody: "'Work Sans', system-ui, sans-serif",
    cornerRadius: 'medium',
    spacingDensity: 'spacious',
    isDark: false,
    mapStyle: 'light',
    heroOverlay: 'linear-gradient(to top, rgba(70,53,39,0.7), rgba(70,53,39,0.06) 58%, transparent)',
  },
}

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      default:
        h = (r - g) / d + 4
    }
    h *= 60
  }

  return { h, s, l }
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0
  let g = 0
  let b = 0

  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]

  const toHex = (v) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0')

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

function applyHueShift(hex, shiftDegrees = 0, warmCoolBias) {
  const bias = warmCoolBias === 'warmer' ? -8 : warmCoolBias === 'cooler' ? 8 : 0
  const clampedShift = Math.max(-30, Math.min(30, shiftDegrees || 0))
  const { h, s, l } = hexToHsl(hex)
  return hslToHex(h + clampedShift + bias, s, l)
}

export function resolveTheme(presetId, tuning = {}) {
  const preset = ALBUM_THEME_PRESETS[presetId] ?? ALBUM_THEME_PRESETS.editorialDarkGold
  const accent = applyHueShift(preset.palette.accent, tuning.accentHueShift, tuning.warmCoolBias)
  return { ...preset, palette: { ...preset.palette, accent } }
}
