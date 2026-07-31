import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import {
  createAlbum,
  listMyAlbums,
  listPhotos,
  uploadPhotoFile,
  insertPhotoRow,
  updateAlbumLayout,
  getSignedUrls,
  deleteAlbum,
  renameAlbum,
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

// --- shared inline-style primitives (matching the app's token system) --------

const input = {
  padding: '9px 11px',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border)',
  backgroundColor: 'var(--surface-2)',
  color: 'var(--text-h)',
  fontSize: '14px',
  width: '100%',
  outline: 'none',
}

const label = {
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'var(--muted)',
}

const VARIANTS = {
  primary: { backgroundColor: 'var(--primary)', color: '#fff', border: '1px solid transparent' },
  secondary: { backgroundColor: 'var(--surface-2)', color: 'var(--text-h)', border: '1px solid var(--border)' },
  success: { backgroundColor: 'var(--success)', color: '#052e16', border: '1px solid transparent' },
  danger: { backgroundColor: 'var(--danger)', color: '#fff', border: '1px solid transparent' },
  ghost: { backgroundColor: 'transparent', color: 'var(--muted)', border: '1px solid transparent' },
}

function Button({ variant = 'secondary', disabled, style, children, ...rest }) {
  return (
    <button
      disabled={disabled}
      style={{
        padding: '9px 14px',
        borderRadius: 'var(--radius-sm)',
        fontSize: '13.5px',
        fontWeight: 600,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        ...VARIANTS[variant],
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  )
}

function Panel({ title, action, children }) {
  return (
    <section
      style={{
        padding: '16px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      {(title || action) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          {title && <span style={label}>{title}</span>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

function ConfirmDialog({ title, body, confirmLabel, busy, onConfirm, onCancel }) {
  return (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 3000,
        background: 'rgba(2, 6, 23, 0.62)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-md)',
          boxShadow: 'var(--shadow-lg)',
          padding: '22px',
          maxWidth: '380px',
          width: '100%',
        }}
      >
        <h3 style={{ fontSize: '16px', marginBottom: '8px' }}>{title}</h3>
        <p style={{ fontSize: '13.5px', color: 'var(--text)', lineHeight: 1.55, marginBottom: '18px' }}>{body}</p>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            {busy ? 'Deleting...' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

function TravelMapView({ theme, photos }) {
  const resolvedTheme = resolveTheme(theme?.presetId, theme?.tuning)
  const geoPhotos = photos.filter((p) => p.latitude != null && p.longitude != null)

  return (
    <div
      style={{
        ...themeToCssVars(resolvedTheme),
        backgroundColor: 'var(--bg-color)',
        padding: 'calc(var(--spacing) * 1.5)',
        height: '100%',
        minHeight: '400px',
      }}
    >
      {geoPhotos.length === 0 ? (
        <div
          style={{
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-soft)',
            textAlign: 'center',
            maxWidth: '420px',
            margin: '0 auto',
            lineHeight: 1.6,
          }}
        >
          None of these photos have location data yet. Photos need GPS EXIF — most phone camera shots have it
          if location services were on.
        </div>
      ) : (
        <MapCard
          photos={geoPhotos}
          caption={`${geoPhotos.length} photo${geoPhotos.length === 1 ? '' : 's'} on the map`}
        />
      )}
    </div>
  )
}

// --- main -------------------------------------------------------------------

export default function AlbumsTab({ user }) {
  const isMobile = useIsMobile()
  const [albums, setAlbums] = useState([])
  const [selectedAlbum, setSelectedAlbum] = useState(null)
  const [photos, setPhotos] = useState([])
  const [creatingNew, setCreatingNew] = useState(false)
  const [newAlbumName, setNewAlbumName] = useState('')
  const [files, setFiles] = useState([])
  const [previews, setPreviews] = useState([])
  const [dragOver, setDragOver] = useState(false)
  const [caption, setCaption] = useState('')
  const [instruction, setInstruction] = useState('')
  const [autoCaption, setAutoCaption] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [profiles, setProfiles] = useState([])
  const [targetUserId, setTargetUserId] = useState('')
  const [sharing, setSharing] = useState(false)
  const [shared, setShared] = useState(false)
  const [refineInstruction, setRefineInstruction] = useState('')
  const [selectedPhotoId, setSelectedPhotoId] = useState(null)
  const [selectedChapterId, setSelectedChapterId] = useState(null)
  const [refining, setRefining] = useState(false)
  const [showTravelMap, setShowTravelMap] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [renamingId, setRenamingId] = useState(null)
  const [renameValue, setRenameValue] = useState('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    refreshAlbums()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id])

  useEffect(() => {
    async function fetchProfiles() {
      const { data, error: profilesError } = await supabase
        .from('profiles')
        .select('id, email')
        .neq('id', user.id)
        .order('email', { ascending: true })

      if (!profilesError) setProfiles(data)
    }
    fetchProfiles()
  }, [user.id])

  // Object URLs for the pre-upload thumbnail strip have to be revoked or every
  // file picked leaks a blob for the lifetime of the tab.
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file))
    setPreviews(urls)
    return () => urls.forEach(URL.revokeObjectURL)
  }, [files])

  async function refreshAlbums() {
    try {
      setAlbums(await listMyAlbums(user.id))
    } catch (err) {
      setError(err.message)
    }
  }

  async function selectAlbum(album) {
    setSelectedAlbum(album)
    setCreatingNew(false)
    setShared(false)
    setError('')
    setWarning('')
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
      albumTitle: album.layout?.albumTitle,
      albumSubtitle: album.layout?.albumSubtitle,
      voice: album.layout?.voice,
      hero: album.layout?.hero,
      chapters: album.layout?.chapters,
    }
  }

  async function persistDesign(album, result) {
    const updated = await updateAlbumLayout(
      album.id,
      { presetId: result.themePreset, tuning: result.themeTuning },
      {
        hero: result.hero,
        chapters: result.chapters,
        albumTitle: result.albumTitle,
        albumSubtitle: result.albumSubtitle,
        voice: result.voice,
      },
      result.themePreset
    )
    setSelectedAlbum(updated)
    setWarning(result.warning || '')
    await refreshPhotos(updated)
    return updated
  }

  const addFiles = (incoming) => {
    const images = Array.from(incoming).filter((f) => f.type.startsWith('image/'))
    if (images.length > 0) setFiles((current) => [...current, ...images])
  }

  const handleUpload = async (e) => {
    e.preventDefault()
    if (files.length === 0 || busy) return
    if (creatingNew && !newAlbumName.trim()) return
    if (!creatingNew && !selectedAlbum) return

    setBusy(true)
    setError('')
    setWarning('')
    setShared(false)

    try {
      let album = selectedAlbum
      if (creatingNew) {
        setStatus('Creating album...')
        album = await createAlbum(user.id, newAlbumName.trim())
        setSelectedAlbum(album)
        setCreatingNew(false)
        setNewAlbumName('')
      }

      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        setStatus(`Reading photo ${i + 1} of ${files.length}...`)
        const exif = await extractExif(file)

        const hasGps = exif.latitude != null && exif.longitude != null
        const location = hasGps
          ? await reverseGeocodeStructured(exif.latitude, exif.longitude)
          : { city: null, country: null, label: null }

        let photoCaption = caption
        if (autoCaption) {
          setStatus(`Captioning photo ${i + 1} of ${files.length}...`)
          try {
            photoCaption = await generateCaption(file, { locationLabel: location.label, hint: caption })
          } catch (captionErr) {
            console.error('Auto-caption failed, falling back to the manual caption:', captionErr)
          }
        }

        setStatus(`Uploading photo ${i + 1} of ${files.length}...`)
        const storagePath = await uploadPhotoFile(user.id, album.id, file)
        await insertPhotoRow({
          albumId: album.id,
          ownerId: user.id,
          storagePath,
          caption: photoCaption,
          exif,
          location,
        })
      }

      const allPhotos = await listPhotos(album.id)
      const result = await generateAlbumDesign({
        chapters: clusterPhotosIntoChapters(allPhotos),
        photos: allPhotos,
        albumName: album.name,
        existingDesign: existingDesignFrom(album),
        instruction: instruction.trim() || null,
        onProgress: setStatus,
      })

      await persistDesign(album, result)
      await refreshAlbums()

      setFiles([])
      setCaption('')
      setInstruction('')
      if (fileInputRef.current) fileInputRef.current.value = ''
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  const handleRefine = async (e) => {
    e.preventDefault()
    if (!selectedAlbum || !refineInstruction.trim() || refining) return

    setRefining(true)
    setError('')
    setWarning('')

    try {
      const allPhotos = await listPhotos(selectedAlbum.id)
      const result = await generateAlbumDesign({
        chapters: clusterPhotosIntoChapters(allPhotos),
        photos: allPhotos,
        albumName: selectedAlbum.name,
        existingDesign: existingDesignFrom(selectedAlbum),
        instruction: refineInstruction.trim(),
        targetPhotoId: selectedPhotoId,
        targetChapterId: selectedChapterId,
        onProgress: setStatus,
      })

      await persistDesign(selectedAlbum, result)
      setRefineInstruction('')
      setSelectedPhotoId(null)
      setSelectedChapterId(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setRefining(false)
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

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return

    setDeleting(true)
    setError('')

    try {
      await deleteAlbum(deleteTarget.id)
      if (selectedAlbum?.id === deleteTarget.id) {
        setSelectedAlbum(null)
        setPhotos([])
      }
      setDeleteTarget(null)
      await refreshAlbums()
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(false)
    }
  }

  const commitRename = async (albumId) => {
    const name = renameValue.trim()
    setRenamingId(null)
    if (!name) return

    try {
      const updated = await renameAlbum(albumId, name)
      if (selectedAlbum?.id === albumId) setSelectedAlbum(updated)
      await refreshAlbums()
    } catch (err) {
      setError(err.message)
    }
  }

  const working = busy || refining
  const canUpload =
    !busy && files.length > 0 && (creatingNew ? newAlbumName.trim() : selectedAlbum)

  return (
    <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', flex: 1, minHeight: 0 }}>
      {/* ---- left rail ---- */}
      <div
        style={{
          width: isMobile ? '100%' : '350px',
          height: isMobile ? '58%' : 'auto',
          flexShrink: 0,
          borderRight: isMobile ? 'none' : '1px solid var(--border)',
          borderBottom: isMobile ? '1px solid var(--border)' : 'none',
          backgroundColor: 'var(--surface)',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          overflowY: 'auto',
        }}
      >
        <Panel
          title="Your albums"
          action={
            <Button
              variant="ghost"
              onClick={() => {
                setCreatingNew(true)
                setSelectedAlbum(null)
                setPhotos([])
                setShared(false)
                setWarning('')
              }}
              style={{ color: 'var(--primary)', padding: '4px 8px' }}
            >
              + New
            </Button>
          }
        >
          {albums.length === 0 && !creatingNew && (
            <div style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.55 }}>
              No albums yet. Hit <strong>+ New</strong>, drop in some photos, and one gets designed for you.
            </div>
          )}

          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {albums.map((album) => {
              const isActive = selectedAlbum?.id === album.id && !creatingNew
              return (
                <li key={album.id}>
                  {renamingId === album.id ? (
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={() => commitRename(album.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(album.id)
                        if (e.key === 'Escape') setRenamingId(null)
                      }}
                      style={{ ...input, fontSize: '13.5px' }}
                    />
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        borderRadius: 'var(--radius-sm)',
                        background: isActive ? 'var(--primary-soft)' : 'transparent',
                      }}
                    >
                      <button
                        onClick={() => selectAlbum(album)}
                        onDoubleClick={() => {
                          setRenamingId(album.id)
                          setRenameValue(album.name)
                        }}
                        title="Click to open, double-click to rename"
                        style={{
                          flex: 1,
                          minWidth: 0,
                          textAlign: 'left',
                          padding: '9px 10px',
                          border: 'none',
                          background: 'none',
                          color: isActive ? 'var(--primary)' : 'var(--text-h)',
                          fontSize: '14px',
                          fontWeight: isActive ? 600 : 500,
                          cursor: 'pointer',
                        }}
                      >
                        <span
                          style={{
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {album.name}
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--muted)', fontWeight: 400 }}>
                          {album.layout?.chapters?.length
                            ? `${album.layout.chapters.length} chapter${
                                album.layout.chapters.length === 1 ? '' : 's'
                              } · `
                            : ''}
                          {new Date(album.updated_at ?? album.created_at).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </button>
                      <button
                        onClick={() => setDeleteTarget(album)}
                        aria-label={`Delete album ${album.name}`}
                        title="Delete album"
                        style={{
                          border: 'none',
                          background: 'none',
                          color: 'var(--muted)',
                          cursor: 'pointer',
                          fontSize: '15px',
                          padding: '8px 10px',
                          lineHeight: 1,
                        }}
                      >
                        🗑
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </Panel>

        {/* ---- upload ---- */}
        <form onSubmit={handleUpload}>
          <Panel title={creatingNew ? 'New album' : selectedAlbum ? `Add to ${selectedAlbum.name}` : 'Add photos'}>
            {creatingNew && (
              <input
                type="text"
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
                placeholder="Album name, e.g. Paris Trip"
                style={input}
              />
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                addFiles(e.dataTransfer.files)
              }}
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: `1.5px dashed ${dragOver ? 'var(--primary)' : 'var(--border)'}`,
                backgroundColor: dragOver ? 'var(--primary-soft)' : 'var(--surface-2)',
                borderRadius: 'var(--radius-md)',
                padding: '18px 14px',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'background-color 0.15s ease, border-color 0.15s ease',
              }}
            >
              <div style={{ fontSize: '20px', marginBottom: '4px' }}>🖼️</div>
              <div style={{ fontSize: '13px', color: 'var(--text-h)', fontWeight: 600 }}>
                {files.length > 0 ? `${files.length} photo${files.length === 1 ? '' : 's'} ready` : 'Drop photos here'}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--muted)', marginTop: '2px' }}>or click to browse</div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => addFiles(e.target.files)}
                disabled={busy}
                style={{ display: 'none' }}
              />
            </div>

            {previews.length > 0 && (
              <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '4px' }}>
                {previews.map((url, i) => (
                  <div key={url} style={{ position: 'relative', flexShrink: 0 }}>
                    <img
                      src={url}
                      alt=""
                      style={{ width: '52px', height: '52px', objectFit: 'cover', borderRadius: '6px', display: 'block' }}
                    />
                    <button
                      type="button"
                      onClick={() => setFiles((current) => current.filter((_, index) => index !== i))}
                      aria-label="Remove photo"
                      style={{
                        position: 'absolute',
                        top: '-4px',
                        right: '-4px',
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        border: 'none',
                        background: 'rgba(2,6,23,0.8)',
                        color: '#fff',
                        fontSize: '10px',
                        cursor: 'pointer',
                        lineHeight: 1,
                      }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={autoCaption ? 'Context for the AI captions (optional)' : 'Caption for these photos (optional)'}
              disabled={busy}
              style={input}
            />

            <textarea
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder={'How should it feel? e.g. "quiet and wintry, lots of white space"'}
              rows={2}
              disabled={busy}
              style={{ ...input, resize: 'vertical', lineHeight: 1.5 }}
            />

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13px',
                color: 'var(--text)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={autoCaption}
                onChange={(e) => setAutoCaption(e.target.checked)}
                disabled={busy}
              />
              Write captions with AI
            </label>

            <Button type="submit" variant="primary" disabled={!canUpload}>
              {busy ? status || 'Working...' : creatingNew ? 'Create album' : 'Add & redesign'}
            </Button>

            {working && (
              <div style={{ height: '3px', borderRadius: '999px', backgroundColor: 'var(--border)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: '38%',
                    borderRadius: '999px',
                    backgroundColor: 'var(--primary)',
                    animation: 'album-progress 1.1s ease-in-out infinite',
                  }}
                />
              </div>
            )}

            {error && (
              <div style={{ color: 'var(--danger)', fontSize: '12.5px', lineHeight: 1.5 }}>{error}</div>
            )}
            {warning && (
              <div style={{ color: 'var(--muted)', fontSize: '12.5px', lineHeight: 1.5 }}>{warning}</div>
            )}
          </Panel>
        </form>

        {/* ---- refine ---- */}
        {selectedAlbum && !creatingNew && photos.length > 0 && (
          <form onSubmit={handleRefine}>
            <Panel title="Refine">
              <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '4px' }}>
                {photos.map((photo) => (
                  <img
                    key={photo.id}
                    src={photo.url}
                    alt={photo.caption || ''}
                    onClick={() => setSelectedPhotoId(selectedPhotoId === photo.id ? null : photo.id)}
                    style={{
                      width: '46px',
                      height: '46px',
                      objectFit: 'cover',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      flexShrink: 0,
                      outline: selectedPhotoId === photo.id ? '2px solid var(--primary)' : 'none',
                      outlineOffset: '1px',
                      opacity: selectedPhotoId && selectedPhotoId !== photo.id ? 0.45 : 1,
                      transition: 'opacity 0.15s ease',
                    }}
                  />
                ))}
              </div>

              <select
                value={selectedChapterId ?? ''}
                onChange={(e) => setSelectedChapterId(e.target.value || null)}
                style={{ ...input, fontSize: '13px' }}
              >
                <option value="">Whole album</option>
                {(selectedAlbum.layout?.chapters ?? []).map((c) => (
                  <option key={c.chapterId} value={c.chapterId}>
                    Just: {c.title}
                  </option>
                ))}
              </select>

              {(selectedPhotoId || selectedChapterId) && (
                <div style={{ fontSize: '11.5px', color: 'var(--primary)', lineHeight: 1.45 }}>
                  Scoped edit — only this part gets redesigned, everything else stays exactly as it is.
                </div>
              )}

              <textarea
                value={refineInstruction}
                onChange={(e) => setRefineInstruction(e.target.value)}
                placeholder={'e.g. "make this one the full-width shot" or "darker, moodier theme"'}
                rows={3}
                disabled={refining}
                style={{ ...input, resize: 'vertical', lineHeight: 1.5 }}
              />

              <Button type="submit" variant="primary" disabled={refining || !refineInstruction.trim()}>
                {refining ? status || 'Redesigning...' : 'Apply changes'}
              </Button>
            </Panel>
          </form>
        )}

        {/* ---- share ---- */}
        {selectedAlbum && !creatingNew && (
          <Panel title="Share to chat">
            <select value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)} style={{ ...input, fontSize: '13px' }}>
              <option value="">Select a person...</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.email}
                </option>
              ))}
            </select>
            <Button variant="success" onClick={handleShare} disabled={!targetUserId || sharing}>
              {sharing ? 'Sharing...' : shared ? 'Shared ✓' : 'Send'}
            </Button>
          </Panel>
        )}
      </div>

      {/* ---- preview ---- */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, backgroundColor: 'var(--bg)' }}>
        {selectedAlbum && (
          <div
            style={{
              padding: '9px 16px',
              borderBottom: '1px solid var(--border)',
              backgroundColor: 'var(--surface)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--text-h)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {selectedAlbum.name}
              <span style={{ color: 'var(--muted)', fontWeight: 400 }}>
                {' '}
                · {photos.length} photo{photos.length === 1 ? '' : 's'}
              </span>
            </span>
            <Button
              variant={showTravelMap ? 'primary' : 'secondary'}
              onClick={() => setShowTravelMap((v) => !v)}
              style={{ flexShrink: 0, padding: '6px 12px' }}
            >
              🗺️ {showTravelMap ? 'Album' : 'Map'}
            </Button>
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
            <div
              style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--muted)',
                textAlign: 'center',
                padding: '32px',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '40px' }}>{creatingNew ? '✨' : '📖'}</div>
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-h)' }}>
                {creatingNew ? 'Name it, then drop in photos' : 'Pick an album, or start a new one'}
              </div>
              <div style={{ fontSize: '13px', maxWidth: '340px', lineHeight: 1.6 }}>
                Photos are grouped into chapters by where and when they were taken, then laid out and captioned
                for you.
              </div>
            </div>
          )}
        </div>
      </div>

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete "${deleteTarget.name}"?`}
          body="This permanently removes the album, every photo in it, and the underlying files. Anyone you shared it with will see it as no longer available. This can't be undone."
          confirmLabel="Delete album"
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => !deleting && setDeleteTarget(null)}
        />
      )}
    </div>
  )
}
