import { supabase } from '../supabase'

export async function getOrCreateConversation(myId, otherId) {
  const userA = myId < otherId ? myId : otherId
  const userB = myId < otherId ? otherId : myId

  const { data: existing, error: findError } = await supabase
    .from('conversations')
    .select('id')
    .eq('user_a', userA)
    .eq('user_b', userB)
    .maybeSingle()

  if (findError) throw findError
  if (existing) return existing.id

  const { data: created, error: createError } = await supabase
    .from('conversations')
    .insert({ user_a: userA, user_b: userB })
    .select('id')
    .single()

  if (createError) {
    // Someone else raced us and created it first — fetch it instead.
    const { data: fallback, error: fallbackError } = await supabase
      .from('conversations')
      .select('id')
      .eq('user_a', userA)
      .eq('user_b', userB)
      .single()

    if (fallbackError) throw createError
    return fallback.id
  }

  return created.id
}
