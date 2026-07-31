import { streamAIText } from './aiText'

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

LIVE MULTIPLAYER: if the user asks for a game to play with a friend / another player / two players / live, or otherwise implies two people should share the same live game state, write it against the host page's \`window.gameRoom\` bridge (it is injected automatically — do not define it yourself, do not check if it exists first):
- \`window.gameRoom.playerId\` is either \`'host'\` or \`'guest'\`; \`window.gameRoom.isHost\` is a boolean.
- \`window.gameRoom.broadcastState(state)\` sends a JSON-serializable snapshot of the shared game state to the other player. Call it every time a local action changes state that both players must see (a move, a score, a turn change).
- \`window.gameRoom.onState(callback)\` registers a callback invoked with the peer's latest \`state\` whenever they broadcast — apply it to local state and re-render.
Design the game so exactly one shared \`state\` object captures everything both players need to see (board, turn, scores, etc), both players run the same rendering code, and turn-taking is enforced by checking \`gameRoom.playerId\` against whose turn \`state\` says it is. Do not attempt any other networking (no WebSockets, no fetch to a backend) — \`gameRoom\` is the only channel between the two players. For single-player widgets, ignore \`gameRoom\` entirely.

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
  const messages = [...history, { role: 'user', text: prompt }]

  const fullText = await streamAIText({
    system: SYSTEM_INSTRUCTION,
    messages,
    onDelta,
  })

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
