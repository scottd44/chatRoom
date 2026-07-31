import { useEffect, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { tilesFor } from './mapTiles'

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

function FitBounds({ points }) {
  const map = useMap()
  const fitted = useRef(false)

  useEffect(() => {
    if (fitted.current || points.length === 0) return
    fitted.current = true

    if (points.length === 1) {
      map.setView(points[0], 13)
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [24, 24] })
    }
  }, [map, points])

  return null
}

export default function MapCard({ photos, caption }) {
  const points = photos.map((p) => [p.latitude, p.longitude])
  if (points.length === 0) return null

  return (
    <div>
      {caption && (
        <div
          style={{
            fontFamily: 'var(--font-heading)',
            color: 'var(--text-color)',
            fontSize: '16px',
            marginBottom: 'var(--spacing)',
          }}
        >
          {caption}
        </div>
      )}
      <div style={{ height: '320px', borderRadius: 'var(--corner-radius)', overflow: 'hidden' }}>
        <MapContainer center={points[0]} zoom={12} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution={tilesFor('dark').attribution}
            url={tilesFor('dark').url}
            subdomains={tilesFor('dark').subdomains}
          />
          {photos.map((photo) => (
            <Marker key={photo.id} position={[photo.latitude, photo.longitude]}>
              <Popup>
                {photo.url && (
                  <img src={photo.url} alt="" style={{ width: '140px', display: 'block', marginBottom: '4px' }} />
                )}
                {photo.caption}
              </Popup>
            </Marker>
          ))}
          <FitBounds points={points} />
        </MapContainer>
      </div>
    </div>
  )
}
