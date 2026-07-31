import { streamAIText } from './aiText'

const SYSTEM_INSTRUCTION = `You are an expert front-end engineer building tiny self-contained interactive HTML/CSS/JS widgets inside a live chat with a user.
You can see the full conversation history, including the current full source of the widget (wrapped in <artifact> tags) and every instruction the user has given so far.
Always take the ENTIRE conversation into account — preserve every previous requirement and design decision unless the user's latest message explicitly contradicts it.

There are two response modes:

MODE 1 — New widget. Use this when there is no existing <artifact> yet in the conversation, or the user explicitly asks to start over / completely redesign.
Respond with ONLY one <artifact title="Short Title"> tag wrapping one complete, self-contained HTML document. Inline all CSS and JS, no external resources, no imports, no frameworks.

The document will be embedded in an iframe that can be as narrow as ~320px (a phone screen) as easily as it can be wide, and it must always fill that iframe with no horizontal scrolling and no cut-off content, at any width. Concretely: include \`<meta name="viewport" content="width=device-width, initial-scale=1.0">\`; put \`box-sizing: border-box\` on \`*\`; size the root layout with \`width: 100%\`/\`100dvh\` or flex/grid, never a fixed pixel width or height on outer containers; use \`clamp()\`, \`%\`, or \`vw\`/\`vh\` instead of large fixed px for anything that should shrink on a small screen (board/canvas size, font sizes, gaps); and make every interactive control (buttons, cells, tap targets) at least ~40px in its smallest dimension so it's usable with a finger, not just a mouse.

MODE 2 — Edit existing widget. Use this for any follow-up that changes, fixes, or adds to the current widget.
Do NOT regenerate the whole file. Respond with ONLY one <edits title="Short Title"> tag containing one or more:
<edit><search>EXACT verbatim snippet copied from the current source</search><replace>the replacement code</replace></edit>
Rules for edits:
- Each <search> block must match the current source character-for-character so it can be found automatically.
- Keep each <search> snippet as short as possible while still uniquely identifying that spot in the file.
- Use several small, targeted <edit> blocks instead of one giant block.
- Keep the title the same unless the user asks to rename the widget.

LIVE MULTIPLAYER: every widget you build may be opened by two different people on two different devices at once (the person who built it, and whoever they shared it with), each running their own copy of this exact HTML. Any game where two people take turns or compete against each other — tic-tac-toe, checkers, connect four, battleship, chess, rock-paper-scissors, a shared drawing/word game, etc. — MUST use the \`window.gameRoom\` bridge to sync so both people see the same live state, even if the user's prompt is just the bare name of the game ("tic tac toe") and never mentions a friend, another player, or "live". Only skip \`gameRoom\` for genuinely single-player widgets with no opposing player (a timer, a calculator, a solitaire/snake/breakout-style game, a form, a data viz).

\`window.gameRoom\` is injected automatically — do not define it yourself, do not check if it exists first, do not feature-detect it, just call it:
- \`window.gameRoom.playerId\` is either \`'host'\` or \`'guest'\`; \`window.gameRoom.isHost\` is a boolean. Assign the two roles to the two sides of the game (e.g. host = X / player 1, guest = O / player 2) and show each person only their own controls for their own side — do not let a player act as both.
- \`window.gameRoom.getInitialState()\` returns the game's current persisted shared state (or \`null\` the very first time it's ever opened). ALWAYS call this once during startup, before rendering anything: if it returns non-null, render from it instead of your default fresh-game state — this is what lets a player who opens the game after their opponent already made moves see the current board immediately, instead of a stale/reset one.
- \`window.gameRoom.broadcastState(state)\` persists and syncs a JSON-serializable snapshot of the entire shared game state to the other player. Call it immediately after every local action that changes state the other player must see (a move, a score, a turn change, a reset).
- \`window.gameRoom.onState(callback)\` registers a callback invoked with the latest shared \`state\` any time it changes (whether from this player's own \`broadcastState\` call or the peer's) — replace local state with it and re-render immediately. This fires live for as long as the game stays open, so both players always see the current board without reloading anything.
Design the game so exactly one shared \`state\` object captures everything both players need to see (board, whose turn it is, scores, win/reset), both players run the identical rendering code against that one \`state\` shape, and a move is only allowed locally when \`state\` says it's this \`gameRoom.playerId\`'s turn. Do not attempt any other networking (no WebSockets, no fetch to a backend) — \`gameRoom\` is the only channel between the two players.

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
