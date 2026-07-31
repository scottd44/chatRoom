import { generateVisionText } from './aiText'

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result.split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// Downscale before sending to Gemini — keeps the vision call fast/cheap and
// doesn't touch the original file that actually gets uploaded/stored.
async function fileToInlineImage(file, maxDim = 768) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)

  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  const data = await blobToBase64(blob)
  return { mimeType: 'image/jpeg', data }
}

// locationLabel: optional human-readable place (from reverseGeocode), hint: optional user-typed context
export async function generateCaption(file, { locationLabel, hint } = {}) {
  const image = await fileToInlineImage(file)

  const promptParts = [
    'Write one short, natural photo caption (max ~15 words), like someone captioning their own memory. No hashtags, no quotes, no emoji.',
  ]
  if (locationLabel) promptParts.push(`It was taken near: ${locationLabel}.`)
  if (hint) promptParts.push(`Context from the person uploading it: ${hint}`)

  const text = await generateVisionText({ prompt: promptParts.join(' '), image })
  return text.trim().replace(/^["']|["']$/g, '')
}
