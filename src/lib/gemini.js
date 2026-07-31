const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY
const GEMINI_STREAM_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:streamGenerateContent'

const SYSTEM_INSTRUCTION = `You are an expert front-end engineer building tiny self-contained interactive HTML/CSS/JS widgets inside a live chat with a user.
You can see the full conversation history, including the current full source of the widget (wrapped in <artifact> tags) and every instruction the user has given so far.
Always take the ENTIRE conversation into account — preserve every previous requirement and design decision unless the user's latest message explicitly contradicts it.

There are two response modes:

MODE 1 — New widget. Use this when there is no existing <artifact> yet in the conversation, or the user explicitly asks to start over / completely redesign.
Respond with ONLY one <artifact title="Short Title"> tag wrapping one complete, self-contained HTML document. Inline all CSS and JS, no external resources, no imports, no frameworks.

MODE 2 — Edit existing widget. Use this for any follow-up that changes, fixes, or adds to the current widget.
Do NOT regenerate the whole file. Respond with ONLY one <edits title="Short Title"> tag containing one or more:
<edit><search>EXACT verbatim snippet copied from the current source</search><replace>the replacement code</replace></edit>
Rules for edits:
- Each <search> block must match the current source character-for-character so it can be found automatically.
- Keep each <search> snippet as short as possible while still uniquely identifying that spot in the file.
- Use several small, targeted <edit> blocks instead of one giant block.
- Keep the title the same unless the user asks to rename the widget.

Never include markdown code fences, explanations, or any text outside the single <artifact> or <edits> tag you output.`

const ARTIFACT_PATTERN = /<artifact\s+title=["']([^"']*)["']\s*>([\s\S]*?)<\/artifact>/i
const EDITS_WRAPPER_PATTERN = /<edits\s+title=["']([^"']*)["']\s*>([\s\S]*?)<\/edits>/i
const EDIT_BLOCK_PATTERN = /<edit>\s*<search>([\s\S]*?)<\/search>\s*<replace>([\s\S]*?)<\/replace>\s*<\/edit>/gi

function applyEdits(currentHtml, editsInner) {
  let html = currentHtml
  let editCount = 0

  for (const match of editsInner.matchAll(EDIT_BLOCK_PATTERN)) {
    const search = match[1]
    const replace = match[2]
    if (!html.includes(search)) {
      throw new Error('Could not apply an edit: the model referenced code that no longer matches the current widget.')
    }
    html = html.replace(search, replace)
    editCount += 1
  }

  if (editCount === 0) {
    throw new Error('Gemini returned an <edits> response with no valid <edit> blocks.')
  }

  return html
}

// history: [{ role: 'user' | 'model', text: string }, ...] — model turns should be
// the synthesized full <artifact> text so the model always reasons from the true current source.
// currentHtml: the widget's current full source, required when the model responds in edit mode.
// onDelta(chunkText, fullTextSoFar) fires as tokens stream in.
export async function streamGenerateArtifact({ history, prompt, currentHtml, onDelta }) {
  if (!GEMINI_API_KEY) {
    throw new Error('Missing VITE_GEMINI_API_KEY in your .env.local')
  }

  const contents = [
    ...history.map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] })),
    { role: 'user', parts: [{ text: prompt }] },
  ]

  const response = await fetch(`${GEMINI_STREAM_ENDPOINT}?alt=sse&key=${GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents,
    }),
  })

  if (!response.ok || !response.body) {
    const errorText = await response.text()
    throw new Error(`Gemini request failed (${response.status}): ${errorText}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let fullText = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue

      const jsonStr = trimmed.slice(5).trim()
      if (!jsonStr) continue

      try {
        const parsed = JSON.parse(jsonStr)
        const parts = parsed?.candidates?.[0]?.content?.parts ?? []
        const delta = parts.map((p) => p.text ?? '').join('')
        if (delta) {
          fullText += delta
          onDelta?.(delta, fullText)
        }
      } catch {
        // partial/incomplete JSON chunk, ignore and wait for more data
      }
    }
  }

  const artifactMatch = fullText.match(ARTIFACT_PATTERN)
  if (artifactMatch) {
    const title = artifactMatch[1].trim() || 'Untitled widget'
    const html = artifactMatch[2].trim()
    return {
      type: 'artifact',
      title,
      html,
      rawText: fullText,
      synthesizedText: `<artifact title="${title}">${html}</artifact>`,
    }
  }

  const editsMatch = fullText.match(EDITS_WRAPPER_PATTERN)
  if (editsMatch) {
    if (!currentHtml) {
      throw new Error('Gemini returned an edit but there is no existing widget to edit.')
    }
    const title = editsMatch[1].trim()
    const html = applyEdits(currentHtml, editsMatch[2])
    return {
      type: 'edit',
      title,
      html,
      rawText: fullText,
      synthesizedText: `<artifact title="${title}">${html}</artifact>`,
    }
  }

  throw new Error('Gemini response did not contain a valid <artifact> or <edits> tag.')
}
