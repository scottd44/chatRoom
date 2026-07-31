import { supabase } from '../supabase'

// Loads a user's past Studio generations and reshapes them back into the
// transcript/history/activeArtifact shape AIStudio keeps in memory.
export async function loadStudioHistory(userId) {
  const { data, error } = await supabase
    .from('studio_generations')
    .select('id, prompt, title, html, type, synthesized_text, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })

  if (error) throw error

  const transcript = []
  const history = []

  for (const row of data) {
    transcript.push({ id: `${row.id}-prompt`, role: 'user', text: row.prompt })
    transcript.push({ id: row.id, role: 'model', title: row.title, html: row.html, type: row.type })
    history.push({ role: 'user', text: row.prompt })
    history.push({ role: 'model', text: row.synthesized_text })
  }

  const last = data[data.length - 1]
  const activeArtifact = last ? { title: last.title, html: last.html } : null

  return { transcript, history, activeArtifact }
}

export async function saveGeneration(userId, { prompt, title, html, type, synthesizedText }) {
  const { error } = await supabase.from('studio_generations').insert({
    user_id: userId,
    prompt,
    title,
    html,
    type,
    synthesized_text: synthesizedText,
  })

  if (error) throw error
}
