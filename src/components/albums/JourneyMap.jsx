import { useEffect, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { tilesFor } from './mapTiles'
import { scrollToChapter } from './chapterScroll'

const PIN_STYLE_ID = 'album-chapter-pin-styles'

function ensurePinStylesInjected() {
  if (document.getElementById(PIN_STYLE_ID)) return

  const style = document.createElement('style')
  style.id = PIN_STYLE_ID
  style.textContent = `
    .album-chapter-pin { display: flex; align-items: center; justify-content: center; }
    .pin-badge {
      width: 32px; height: 32px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      background: var(--pin-color, #c9a24b);
      border: 2px solid rgba(255,255,255,0.85);
      box-shadow: 0 2px 8px rgba(0,0,0,0.4);
      font-size: 14px; cursor: pointer;
      transition: transform 0.15s ease;
    }
    .pin-badge:hover { transform: scale(1.12); }
    .pin-badge--pulse::after {
      content: ''; position: absolute; inset: -6px; border-radius: 50%;
      border: 2px solid var(--pin-color, #c9a24b);
      animation: pin-pulse 2s ease-out infinite;
    }
    @keyframes pin-pulse {
      0% { transform: scale(0.8); opacity: 0.8; }
      100% { transform: scale(1.8); opacity: 0; }
    }
    .leaflet-control-zoom { transform: scale(0.85); transform-origin: bottom right; }
  `
  document.head.appendChild(style)
}

function chapterDivIcon(chapter, accentHex, pulse) {
  return L.divIcon({
    className: 'album-chapter-pin',
    html: `
      <div style="position: relative;">
        <div class="pin-badge ${pulse ? 'pin-badge--pulse' : ''}" style="--pin-color: ${accentHex}">
          <span>${chapter.flagEmoji ?? '📍'}</span>
        </div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  })
}

function FitBounds({ points }) {
  const map = useMap()
  const fitted = useRef(false)

  useEffect(() => {
    if (fitted.current || points.length === 0) return
    fitted.current = true

    if (points.length === 1) {
      map.setView(points[0], 11)
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [32, 32] })
    }
  }, [map, points])

  return null
}

export default function JourneyMap({ chapters, theme, activeChapterId }) {
  useEffect(() => {
    ensurePinStylesInjected()
  }, [])

  const geoChapters = chapters.filter((c) => c.lat != null && c.lon != null)
  if (geoChapters.length === 0) return null

  const points = geoChapters.map((c) => [c.lat, c.lon])
  const tiles = tilesFor(theme.mapStyle)
  const accentHex = theme.palette.accent

  return (
    <div style={{ height: '420px', borderRadius: 'var(--corner-radius)', overflow: 'hidden' }}>
      <MapContainer center={points[0]} zoom={5} style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution={tiles.attribution} url={tiles.url} subdomains={tiles.subdomains} />
        {points.length > 1 && (
          <Polyline positions={points} pathOptions={{ color: accentHex, dashArray: '6 8', weight: 2, opacity: 0.8 }} />
        )}
        {geoChapters.map((chapter) => (
          <Marker
            key={chapter.chapterId}
            position={[chapter.lat, chapter.lon]}
            icon={chapterDivIcon(chapter, accentHex, chapter.chapterId === activeChapterId)}
            eventHandlers={{ click: () => scrollToChapter(chapter.chapterId) }}
          />
        ))}
        <FitBounds points={points} />
      </MapContainer>
    </div>
  )
}
