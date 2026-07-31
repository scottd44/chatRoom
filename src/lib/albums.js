import { supabase } from '../supabase'
import { resolveTheme } from './albumThemePresets'

export const defaultTheme = resolveTheme('editorialDarkGold', {})

export async function createAlbum(ownerId, name) {
  const { data, error } = await supabase
    .from('albums')
    .insert({ owner_id: ownerId, name })
    .select('*')
    .single()

  if (error) throw error
  return data
}

export async function listMyAlbums(ownerId) {
  const { data, error } = await supabase
    .from('albums')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data
}

export async function getAlbum(albumId) {
  const { data, error } = await supabase.from('albums').select('*').eq('id', albumId).single()
  if (error) throw error
  return data
}

export async function listPhotos(albumId) {
  const { data, error } = await supabase
    .from('photos')
    .select('*')
    .eq('album_id', albumId)
    .order('taken_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })

  if (error) throw error
  return data
}

function fileExtension(file) {
  const match = file.name.match(/\.([a-zA-Z0-9]+)$/)
  return match ? match[1].toLowerCase() : 'jpg'
}

export async function uploadPhotoFile(ownerId, albumId, file) {
  const path = `${ownerId}/${albumId}/${crypto.randomUUID()}.${fileExtension(file)}`

  const { error } = await supabase.storage.from('album-photos').upload(path, file, {
    contentType: file.type || 'image/jpeg',
  })

  if (error) throw error
  return path
}

export async function getSignedUrls(paths) {
  if (paths.length === 0) return {}

  const { data, error } = await supabase.storage
    .from('album-photos')
    .createSignedUrls(paths, 3600)

  if (error) throw error

  const map = {}
  for (const entry of data) {
    if (entry.signedUrl) {
      map[entry.path] = entry.signedUrl
    } else {
      console.error(`Failed to sign URL for ${entry.path}:`, entry.error)
    }
  }
  return map
}

export async function insertPhotoRow({ albumId, ownerId, storagePath, caption, exif, location }) {
  const { data, error } = await supabase
    .from('photos')
    .insert({
      album_id: albumId,
      owner_id: ownerId,
      storage_path: storagePath,
      caption: caption || null,
      taken_at: exif.takenAt,
      latitude: exif.latitude,
      longitude: exif.longitude,
      width: exif.width,
      height: exif.height,
      location_label: location?.label ?? null,
      location_city: location?.city ?? null,
      location_country: location?.country ?? null,
    })
    .select('*')
    .single()

  if (error) throw error
  return data
}

export async function renameAlbum(albumId, name) {
  const { data, error } = await supabase
    .from('albums')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', albumId)
    .select('*')
    .single()

  if (error) throw error
  return data
}

// Deletes the album row first: that's the authoritative, user-visible action,
// and it cascades to `photos` in one transaction. Storage cleanup runs after as
// best-effort — if it fails the album is still gone everywhere it's visible,
// and the leftover objects are unreachable rather than the reverse (files
// deleted out from under rows that still exist, which would render as an album
// full of broken images).
//
// `messages.album_id` is ON DELETE SET NULL, so an album shared into a chat
// leaves the message in place with a null album_id — ChatBubble renders that as
// "no longer available" rather than opening an empty viewer.
export async function deleteAlbum(albumId) {
  const { data: photoRows, error: listError } = await supabase
    .from('photos')
    .select('storage_path')
    .eq('album_id', albumId)

  if (listError) throw listError

  const { error: deleteError } = await supabase.from('albums').delete().eq('id', albumId)
  if (deleteError) throw deleteError

  const paths = (photoRows ?? []).map((p) => p.storage_path).filter(Boolean)
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage.from('album-photos').remove(paths)
    if (storageError) console.error('Album deleted, but its photo files could not be removed:', storageError)
  }
}

export async function updateAlbumLayout(albumId, theme, layout, themePresetId) {
  const { data, error } = await supabase
    .from('albums')
    .update({
      theme,
      layout,
      theme_preset: themePresetId ?? null,
      layout_version: 2,
      updated_at: new Date().toISOString(),
    })
    .eq('id', albumId)
    .select('*')
    .single()

  if (error) throw error
  return data
}
