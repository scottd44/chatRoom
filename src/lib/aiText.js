import { fetchGeminiWithFallback } from './geminiFetch'
import { fetchGroqWithFallback, GROQ_VISION_MODEL_FALLBACKS } from './groqFetch'
import { providerOrder } from './modelSettings'

// Runs `run(provider)` for each provider in providerOrder(), returning the
// first success. This is the "backup" behavior: if the preferred provider is
// out of quota, missing a key, or errors outright, the other provider is
// tried automatically before giving up.
async function withProviderFallback(run) {
  const order = providerOrder()
  let lastError
  for (const provider of order) {
    try {
      return await run(provider)
    } catch (err) {
      console.error(`${provider} call failed:`, err)
      lastError = err
    }
  }
  throw lastError
}

async function readGeminiSSE(response, onDelta) {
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

  return fullText
}

async function readGroqSSE(response, onDelta) {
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
      if (!jsonStr || jsonStr === '[DONE]') continue

      try {
        const parsed = JSON.parse(jsonStr)
        const delta = parsed?.choices?.[0]?.delta?.content ?? ''
        if (delta) {
          fullText += delta
          onDelta?.(delta, fullText)
        }
      } catch {
        // partial/incomplete JSON chunk, ignore and wait for more data
      }
    }
  }

  return fullText
}

// messages: [{ role: 'user' | 'model', text }]
export async function streamAIText({ system, messages, onDelta }) {
  return withProviderFallback(async (provider) => {
    if (provider === 'groq') {
      const response = await fetchGroqWithFallback({
        body: {
          stream: true,
          messages: [
            { role: 'system', content: system },
            ...messages.map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text })),
          ],
        },
      })
      return readGroqSSE(response, onDelta)
    }

    const response = await fetchGeminiWithFallback({
      method: 'streamGenerateContent',
      query: 'alt=sse',
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
      },
    })
    return readGeminiSSE(response, onDelta)
  })
}

// Structured JSON output. schema is a Gemini-style JSON schema (OBJECT/STRING/etc);
// for Groq it's flattened into the prompt since strict schema enforcement isn't
// reliably available across all Groq models.
export async function generateJSON({ system, user, schema }) {
  return withProviderFallback(async (provider) => {
    if (provider === 'groq') {
      const response = await fetchGroqWithFallback({
        body: {
          response_format: { type: 'json_object' },
          // Reasoning models spend a chunk of this budget on hidden reasoning
          // before writing the JSON, so this needs real headroom above 8192.
          max_completion_tokens: 16384,
          messages: [
            {
              role: 'system',
              content: `${system}\n\nRespond with ONLY a single JSON object matching this schema (as JSON Schema types, roughly translated): ${JSON.stringify(
                schema
              )}`,
            },
            { role: 'user', content: user },
          ],
        },
      })
      const data = await response.json()
      const text = data?.choices?.[0]?.message?.content
      const finishReason = data?.choices?.[0]?.finish_reason
      if (!text) throw new Error('Groq returned an empty response.')
      if (finishReason === 'length') {
        throw new Error('Groq response was truncated before completing valid JSON.')
      }
      // Reasoning models can wrap the JSON in prose or code fences even in
      // json_object mode — pull out the outermost object rather than assuming
      // `text` is bare JSON.
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      return JSON.parse(jsonMatch ? jsonMatch[0] : text)
    }

    const response = await fetchGeminiWithFallback({
      method: 'generateContent',
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: schema,
          temperature: 1,
          maxOutputTokens: 8192,
        },
      },
    })
    const data = await response.json()
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('')
    if (!text) throw new Error('Gemini returned an empty response.')
    return JSON.parse(text)
  })
}

// image: { mimeType, data (base64, no data: prefix) }
export async function generateVisionText({ prompt, image }) {
  return withProviderFallback(async (provider) => {
    if (provider === 'groq') {
      const response = await fetchGroqWithFallback({
        models: GROQ_VISION_MODEL_FALLBACKS,
        body: {
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.data}` } },
              ],
            },
          ],
        },
      })
      const data = await response.json()
      return data?.choices?.[0]?.message?.content ?? ''
    }

    const response = await fetchGeminiWithFallback({
      method: 'generateContent',
      body: {
        contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: image }] }],
      },
    })
    const data = await response.json()
    return data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  })
}
