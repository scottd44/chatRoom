const STORAGE_KEY = 'aiProviderPreference'
export const PROVIDER_CHANGE_EVENT = 'ai-provider-changed'

// 'auto' tries the preferred provider first and silently falls back to the
// other one on failure (quota, missing key, network) — this is the "backup"
// behavior. Picking 'gemini' or 'groq' explicitly still falls back once to
// the other provider if the chosen one fails outright.
export const PROVIDER_OPTIONS = [
  { id: 'auto', label: 'Auto (Gemini → Groq backup)' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'groq', label: 'Groq (Llama)' },
]

export function getSelectedProvider() {
  return localStorage.getItem(STORAGE_KEY) || 'auto'
}

export function setSelectedProvider(id) {
  localStorage.setItem(STORAGE_KEY, id)
  window.dispatchEvent(new Event(PROVIDER_CHANGE_EVENT))
}

// Resolves 'auto' to a concrete primary + backup provider order.
export function providerOrder() {
  const selected = getSelectedProvider()
  if (selected === 'groq') return ['groq', 'gemini']
  return ['gemini', 'groq']
}
