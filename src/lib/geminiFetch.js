const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY

// The Gemini free tier caps requests-per-day PER MODEL. On a 429 from one
// model, retrying the identical request against a different model id gets a
// fresh quota bucket for free — these are distinct models, not aliases of
// each other, so each really does have its own quota.
const GEMINI_MODEL_FALLBACKS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-2.0-flash-lite',
]

// method: 'generateContent' | 'streamGenerateContent'
// query: extra query-string params beyond `key`, e.g. 'alt=sse'
// Returns the first ok Response un-consumed — callers do their own .json()
// or streaming read exactly as before.
export async function fetchGeminiWithFallback({ method, query = '', body }) {
  if (!GEMINI_API_KEY) {
    throw new Error('Missing VITE_GEMINI_API_KEY in your .env.local')
  }

  let lastError
  for (const model of GEMINI_MODEL_FALLBACKS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:${method}?key=${GEMINI_API_KEY}${query ? `&${query}` : ''}`
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    if (response.ok) return response

    if (response.status === 429) {
      lastError = new Error(`Gemini request failed (429) on ${model}: ${await response.text()}`)
      continue
    }

    // Not quota-related — retrying against another model won't help, and
    // would just burn its quota for nothing.
    throw new Error(`Gemini request failed (${response.status}): ${await response.text()}`)
  }

  throw lastError ?? new Error('All Gemini model fallbacks exhausted.')
}
