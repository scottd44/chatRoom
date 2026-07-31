const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY
const GROQ_BASE_URL = 'https://api.groq.com/openai/v1/chat/completions'

// Text-only fallback chain, biggest/most-capable first. gpt-oss-120b is a
// reasoning model (it thinks before answering) — much better quality than the
// instant chat models, at the cost of some latency. The 8b-instant model is
// kept only as a last-resort backup, not because it's good.
export const GROQ_TEXT_MODEL_FALLBACKS = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant']
// Vision-capable models — needed for photo captioning.
export const GROQ_VISION_MODEL_FALLBACKS = [
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
]

// body: OpenAI-style chat completion body (messages, response_format, etc.) minus `model`.
// models: ordered list of model ids to try.
// Returns the first ok Response un-consumed, same contract as fetchGeminiWithFallback.
export async function fetchGroqWithFallback({ body, models = GROQ_TEXT_MODEL_FALLBACKS }) {
  if (!GROQ_API_KEY) {
    throw new Error('Missing VITE_GROQ_API_KEY in your .env.local')
  }

  let lastError
  for (const model of models) {
    // gpt-oss models support a reasoning_effort knob; other models reject
    // unknown fields, so only send it for the models that understand it.
    const extra = model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'high' } : {}
    const response = await fetch(GROQ_BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      body: JSON.stringify({ ...body, ...extra, model }),
    })

    if (response.ok) return response

    // 429 is a plain rate limit; 413 is Groq's "tokens per minute" cap
    // rejecting an oversized request outright, which free-tier TPM limits
    // vary wildly by model (e.g. 8000 TPM for gpt-oss-120b vs. much higher
    // for the smaller instant models) — so both are worth retrying against
    // the next, smaller/cheaper model rather than failing the whole call.
    if (response.status === 429 || response.status === 413) {
      lastError = new Error(`Groq request failed (${response.status}) on ${model}: ${await response.text()}`)
      continue
    }

    throw new Error(`Groq request failed (${response.status}): ${await response.text()}`)
  }

  throw lastError ?? new Error('All Groq model fallbacks exhausted.')
}
