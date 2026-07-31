import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import {
  createAlbum,
  listMyAlbums,
  listPhotos,
  uploadPhotoFile,
  insertPhotoRow,
  updateAlbumLayout,
  getSignedUrls,
} from '../lib/albums'
import { resolveTheme } from '../lib/albumThemePresets'
import { extractExif } from '../lib/exif'
import { generateAlbumDesign } from '../lib/geminiAlbumLayout'
import { generateCaption } from '../lib/geminiCaption'
import { reverseGeocodeStructured } from '../lib/geocode'
import { clusterPhotosIntoChapters } from '../lib/albumClustering'
import { getOrCreateConversation } from '../lib/conversations'
import { useIsMobile } from '../lib/useIsMobile'
import AlbumRenderer from './albums/AlbumRenderer'
import MapCard from './albums/MapCard'
import { themeToCssVars } from './albums/themeVars'

function TravelMapView({ theme, photos }) {
  const resolvedTheme = resolveTheme(theme?.presetId, theme?.tuning)
  const geoPhotos = photos.filter((p) => p.latitude != null && p.longitude != null)

  return (
    <div
      style={{
        ...themeToCssVars(resolvedTheme),
        backgroundColor: 'var(--bg-color)',
        padding: 'var(--spacing)',
        height: '100%',
        minHeight: '400px',
      }}
    >
      {geoPhotos.length === 0 ? (
        <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', textAlign: 'center' }}>
          None of these photos have location data yet. Photos need GPS EXIF (most phone camera shots have it if
          location services were on).
        </div>
      ) : (
        <div style={{ height: '100%' }}>
          <MapCard photos={geoPhotos} caption={`${geoPhotos.length} photo${geoPhotos.length === 1 ? '' : 's'} on the map`} />
        </div>
      )}
    </div>
  )
}

export default function AlbumsTab({ user }) {
  const isMobile = useIsMobile()
  const [albums, setAlbums] = useState([])
  const [selectedAlbum, setSelectedAlbum] = useState(null) // full row
  const [photos, setPhotos] = useState([]) // with .url attached
  const [creatingNew, setCreatingNew] = useState(false)
  const [newAlbumName, setNewAlbumName] = useState('')
  const [files, setFiles] = useState([])
  const [caption, setCaption] = useState('')
  const [instruction, setInstruction] = useState('')
  const [autoCaption, setAutoCaption] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [profiles, setProfiles] = useState([])
  const [targetUserId, setTargetUserId] = useState('')
  const [sharing, setSharing] = useState(false)
  const [shared, setShared] = useState(false)
  const [refineInstruction, setRefineInstruction] = useState('')
  const [selectedPhotoId, setSelectedPhotoId] = useState(null)
  const [selectedChapterId, setSelectedChapterId] = useState(null)
  const [refining, setRefining] = useState(false)
  const [showTravelMap, setShowTravelMap] = useState(false)

  useEffect(() => {
    refreshAlbums()
  }, [user.id])

  useEffect(() => {
    async function fetchProfiles() {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email')
        .neq('id', user.id)
        .order('email', { ascending: true })

      if (!error) setProfiles(data)
    }
    fetchProfiles()
  }, [user.id])

  async function refreshAlbums() {
    const rows = await listMyAlbums(user.id)
    setAlbums(rows)
  }

  async function selectAlbum(album) {
    setSelectedAlbum(album)
    setCreatingNew(false)
    setShared(false)
    setError('')
    setShowTravelMap(false)
    setSelectedChapterId(null)
    setSelectedPhotoId(null)
    await refreshPhotos(album)
  }

  async function refreshPhotos(album) {
    const rows = await listPhotos(album.id)
    const urls = await getSignedUrls(rows.map((p) => p.storage_path))
    setPhotos(rows.map((p) => ({ ...p, url: urls[p.storage_path] })))
  }

  function existingDesignFrom(album) {
    if (!album || (album.layout_version ?? 0) < 2) return null
    return {
      themePreset: album.theme?.presetId,
      themeTuning: album.theme?.tuning,
      hero: album.layout?.hero,
      chapters: album.layout?.chapters,
    }
  }

  const handleUpload = async (e) => {
    e.preventDefault()
    if (files.length === 0 || busy) return
    if (creatingNew && !newAlbumName.trim()) return
    if (!creatingNew && !selectedAlbum) return

    setBusy(true)
    setError('')
    setShared(false)

    try {
      let album = selectedAlbum
      if (creatingNew) {
        setStatus('Creating album...')
        album = await createAlbum(user.id, newAlbumName.trim())
        setSelectedAlbum(album)
        setCreatingNew(false)
      }

      const newPhotoIds = []
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        setStatus(`Uploading ${i + 1}/${files.length}...`)
        const exif = await extractExif(file)

        const hasGps = exif.latitude != null && exif.longitude != null
        const location = hasGps
          ? await reverseGeocodeStructured(exif.latitude, exif.longitude)
          : { city: null, country: null, label: null }

        let photoCaption = caption
        if (autoCaption) {
          setStatus(`Captioning ${i + 1}/${files.length}...`)
          try {
            photoCaption = await generateCaption(file, { locationLabel: location.label, hint: caption })
          } catch (captionErr) {
            console.error('Auto-caption failed, falling back to manual caption:', captionErr)
          }
          setStatus(`Uploading ${i + 1}/${files.length}...`)
        }

        const storagePath = await uploadPhotoFile(user.id, album.id, file)
        const row = await insertPhotoRow({
          albumId: album.id,
          ownerId: user.id,
          storagePath,
          caption: photoCaption,
          exif,
          location,
        })
        newPhotoIds.push(row.id)
      }

      setStatus('Designing your album...')
      const allPhotos = await listPhotos(album.id)
      const chapters = clusterPhotosIntoChapters(allPhotos)
      const result = await generateAlbumDesign({
        chapters,
        photos: allPhotos,
        existingDesign: existingDesignFrom(album),
        instruction: instruction.trim() || 'Arrange these photos nicely.',
        newPhotoIds,
      })

      const updatedAlbum = await updateAlbumLayout(
        album.id,
        { presetId: result.themePreset, tuning: result.themeTuning },
        { hero: result.hero, chapters: result.chapters },
        result.themePreset
      )
      setSelectedAlbum(updatedAlbum)
      await refreshPhotos(updatedAlbum)
      await refreshAlbums()

      setFiles([])
      setCaption('')
      setInstruction('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  const handleShare = async () => {
    if (!selectedAlbum || !targetUserId || sharing) return

    setSharing(true)
    setError('')

    try {
      const conversationId = await getOrCreateConversation(user.id, targetUserId)
      const { error: insertError } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        sender_id: user.id,
        message_type: 'album',
        content: `Shared an album: ${selectedAlbum.name}`,
        album_id: selectedAlbum.id,
        album_title: selectedAlbum.name,
      })

      if (insertError) throw insertError
      setShared(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSharing(false)
    }
  }

  const handleRefine = async (e) => {
    e.preventDefault()
    if (!selectedAlbum || !refineInstruction.trim() || refining) return

    setRefining(true)
    setError('')

    try {
      const allPhotos = await listPhotos(selectedAlbum.id)
      const chapters = clusterPhotosIntoChapters(allPhotos)
      const result = await generateAlbumDesign({
        chapters,
        photos: allPhotos,
        existingDesign: existingDesignFrom(selectedAlbum),
        instruction: refineInstruction.trim(),
        targetPhotoId: selectedPhotoId,
        targetChapterId: selectedChapterId,
      })

      const updatedAlbum = await updateAlbumLayout(
        selectedAlbum.id,
        { presetId: result.themePreset, tuning: result.themeTuning },
        { hero: result.hero, chapters: result.chapters },
        result.themePreset
      )
      setSelectedAlbum(updatedAlbum)
      await refreshPhotos(updatedAlbum)
      setRefineInstruction('')
      setSelectedPhotoId(null)
      setSelectedChapterId(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setRefining(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', flex: 1, minHeight: 0 }}>
      <div
        style={{
          width: isMobile ? '100%' : '340px',
          height: isMobile ? '55%' : 'auto',
          flexShrink: 0,
          borderRight: isMobile ? 'none' : '1px solid #e2e8f0',
          borderBottom: isMobile ? '1px solid #e2e8f0' : 'none',
          backgroundColor: '#fff',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          overflowY: 'auto',
        }}
      >
        <div style={{ padding: '16px', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', textTransform: 'uppercase', marginBottom: '8px' }}>
            Your albums
          </div>
          {albums.length === 0 && <div style={{ fontSize: '13px', color: '#94a3b8' }}>No albums yet.</div>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {albums.map((album) => (
              <li key={album.id}>
                <button
                  onClick={() => selectAlbum(album)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 10px',
                    border: 'none',
                    borderRadius: '6px',
                    background: selectedAlbum?.id === album.id && !creatingNew ? '#eff6ff' : 'transparent',
                    color: selectedAlbum?.id === album.id && !creatingNew ? '#2563eb' : '#1e293b',
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  {album.name}
                </button>
              </li>
            ))}
          </ul>
          <button
            onClick={() => {
              setCreatingNew(true)
              setSelectedAlbum(null)
              setPhotos([])
              setShared(false)
            }}
            style={{
              marginTop: '8px',
              padding: '8px 10px',
              width: '100%',
              borderRadius: '6px',
              border: '1px dashed #cbd5e1',
              background: 'none',
              fontSize: '13px',
              color: '#2563eb',
              cursor: 'pointer',
            }}
          >
            + New album
          </button>
        </div>

        <form onSubmit={handleUpload} style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {creatingNew && (
            <input
              type="text"
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
              placeholder="Album name, e.g. Paris Trip"
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
            />
          )}

          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files))}
            disabled={busy}
            style={{ fontSize: '13px' }}
          />

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Caption (optional)"
            disabled={busy}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
          />

          <textarea
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder='Instructions, e.g. "Add a map card" or "make it feel like a warm travel spread"'
            rows={3}
            disabled={busy}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', resize: 'vertical' }}
          />

          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#334155' }}>
            <input
              type="checkbox"
              checked={autoCaption}
              onChange={(e) => setAutoCaption(e.target.checked)}
              disabled={busy}
            />
            Auto-caption with AI (uses photo content + location)
          </label>

          <button
            type="submit"
            disabled={busy || files.length === 0 || (creatingNew && !newAlbumName.trim()) || (!creatingNew && !selectedAlbum)}
            style={{
              padding: '10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#2563eb',
              color: '#fff',
              fontSize: '14px',
              cursor: 'pointer',
              opacity: busy ? 0.7 : 1,
            }}
          >
            {busy ? status || 'Working...' : 'Upload & Build'}
          </button>

          {error && <div style={{ color: '#dc2626', fontSize: '13px' }}>{error}</div>}
        </form>

        {selectedAlbum && !creatingNew && (
          <div style={{ padding: '16px', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#334155' }}>Share to</label>
            <select
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            >
              <option value="">Select a person...</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.email}
                </option>
              ))}
            </select>
            <button
              onClick={handleShare}
              disabled={!targetUserId || sharing}
              style={{
                padding: '8px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#16a34a',
                color: '#fff',
                fontSize: '13px',
                cursor: !targetUserId || sharing ? 'default' : 'pointer',
                opacity: !targetUserId || sharing ? 0.7 : 1,
              }}
            >
              {sharing ? 'Sharing...' : 'Share to Chat'}
            </button>
            {shared && <div style={{ color: '#16a34a', fontSize: '12px' }}>Shared!</div>}
          </div>
        )}

        {selectedAlbum && !creatingNew && photos.length > 0 && (
          <form
            onSubmit={handleRefine}
            style={{ padding: '16px', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px' }}
          >
            <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#334155' }}>Refine this album</label>

            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
              {photos.map((photo) => (
                <img
                  key={photo.id}
                  src={photo.url}
                  alt=""
                  onClick={() => setSelectedPhotoId(selectedPhotoId === photo.id ? null : photo.id)}
                  style={{
                    width: '48px',
                    height: '48px',
                    objectFit: 'cover',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    flexShrink: 0,
                    outline: selectedPhotoId === photo.id ? '2px solid #2563eb' : 'none',
                    opacity: selectedPhotoId === photo.id ? 1 : 0.85,
                  }}
                />
              ))}
            </div>
            {selectedPhotoId && (
              <div style={{ fontSize: '12px', color: '#2563eb' }}>
                Referring to the selected photo — tap it again to clear.
              </div>
            )}

            {(selectedAlbum.layout?.chapters ?? []).length > 0 && (
              <select
                value={selectedChapterId ?? ''}
                onChange={(e) => setSelectedChapterId(e.target.value || null)}
                style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              >
                <option value="">Or target a whole chapter...</option>
                {selectedAlbum.layout.chapters.map((c) => (
                  <option key={c.chapterId} value={c.chapterId}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}

            <textarea
              value={refineInstruction}
              onChange={(e) => setRefineInstruction(e.target.value)}
              placeholder='e.g. "make this photo bigger" or "change the theme to something darker and moody"'
              rows={3}
              disabled={refining}
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', resize: 'vertical' }}
            />

            <button
              type="submit"
              disabled={refining || !refineInstruction.trim()}
              style={{
                padding: '10px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#7c3aed',
                color: '#fff',
                fontSize: '14px',
                cursor: 'pointer',
                opacity: refining ? 0.7 : 1,
              }}
            >
              {refining ? 'Applying changes...' : 'Apply changes'}
            </button>
          </form>
        )}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, backgroundColor: '#f8fafc' }}>
        {selectedAlbum && (
          <div
            style={{
              padding: '10px 16px',
              borderBottom: '1px solid #e2e8f0',
              backgroundColor: '#fff',
              display: 'flex',
              justifyContent: 'flex-end',
            }}
          >
            <button
              onClick={() => setShowTravelMap((v) => !v)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: showTravelMap ? '#2563eb' : '#fff',
                color: showTravelMap ? '#fff' : '#334155',
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              🗺️ {showTravelMap ? 'Back to album' : 'Travel Map'}
            </button>
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
          {selectedAlbum ? (
            showTravelMap ? (
              <TravelMapView theme={selectedAlbum.theme} photos={photos} />
            ) : (
              <AlbumRenderer
                theme={selectedAlbum.theme}
                layout={selectedAlbum.layout}
                layoutVersion={selectedAlbum.layout_version}
                photos={photos}
              />
            )
          ) : (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
              {creatingNew ? 'Fill out the form to build your first album.' : 'Pick an album or start a new one.'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
