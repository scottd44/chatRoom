import { useEffect, useState } from 'react'
import { getAlbum, listPhotos, getSignedUrls } from '../lib/albums'
import AlbumRenderer from './albums/AlbumRenderer'

export default function AlbumModal({ albumId, onClose }) {
  const [album, setAlbum] = useState(null)
  const [photos, setPhotos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isMounted = true

    async function load() {
      try {
        const [albumRow, photoRows] = await Promise.all([getAlbum(albumId), listPhotos(albumId)])
        const urls = await getSignedUrls(photoRows.map((p) => p.storage_path))
        if (!isMounted) return

        setAlbum(albumRow)
        setPhotos(photoRows.map((p) => ({ ...p, url: urls[p.storage_path] })))
      } catch (err) {
        if (isMounted) setError(err.message)
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    load()
    return () => {
      isMounted = false
    }
  }, [albumId])

  useEffect(() => {
    function onKeyDown(e) {
      // Defer to the photo lightbox if one is open — otherwise a single Escape
      // would close the photo and the whole album together.
      if (e.key === 'Escape' && !document.querySelector('[data-album-lightbox]')) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: '#000',
        zIndex: 1000,
        overflowY: 'auto',
      }}
    >
      <button
        onClick={onClose}
        style={{
          position: 'fixed',
          top: '16px',
          right: '16px',
          zIndex: 1001,
          background: 'rgba(0,0,0,0.5)',
          border: '1px solid rgba(255,255,255,0.4)',
          borderRadius: '999px',
          width: '36px',
          height: '36px',
          color: '#fff',
          fontSize: '16px',
          cursor: 'pointer',
        }}
        aria-label="Close album"
      >
        ✕
      </button>

      {loading ? (
        <div style={{ height: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
          Loading album...
        </div>
      ) : error ? (
        <div style={{ height: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f87171' }}>
          {error}
        </div>
      ) : (
        <AlbumRenderer theme={album.theme} layout={album.layout} layoutVersion={album.layout_version} photos={photos} />
      )}
    </div>
  )
}
