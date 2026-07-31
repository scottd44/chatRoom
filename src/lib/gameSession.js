import { supabase } from '../supabase'

export async function createGameSession({ hostId, guestId, title, html }) {
  const { data, error } = await supabase
    .from('game_sessions')
    .insert({ host_id: hostId, guest_id: guestId, title, html })
    .select('id')
    .single()

  if (error) throw error
  return data.id
}

export async function getGameSession(sessionId) {
  const { data, error } = await supabase
    .from('game_sessions')
    .select('id, host_id, guest_id, title, html, state')
    .eq('id', sessionId)
    .single()

  if (error) throw error
  return data
}

// Persists the latest shared game state so a player who reopens the game (or
// opens it for the first time after their opponent already made moves) picks
// up exactly where the board currently is, not the artifact's original state.
export async function saveGameSessionState(sessionId, state) {
  const { error } = await supabase.from('game_sessions').update({ state }).eq('id', sessionId)
  if (error) throw error
}

// Injects a `window.gameRoom` bridge into the generated document so a game's own
// script can opt into syncing state with the other player, without us having to
// parse/rewrite arbitrary AI-generated game logic.
//
// Bridge API available inside the iframe:
//   gameRoom.playerId              'host' | 'guest'
//   gameRoom.isHost                boolean
//   gameRoom.getInitialState()     the latest persisted state (or null on a fresh game) — call this once on load
//   gameRoom.broadcastState(state) persist + sync a JSON-serializable state update to the peer
//   gameRoom.onState(callback)     callback(state) fires whenever the shared state changes (own or peer's writes)
export function buildLiveGameHtml(html, { playerId, initialState }) {
  const bridgeScript = `
<script>
(function () {
  var playerId = ${JSON.stringify(playerId)};
  var initialState = ${JSON.stringify(initialState ?? null)};
  var listeners = [];
  window.gameRoom = {
    playerId: playerId,
    isHost: playerId === 'host',
    getInitialState: function () {
      return initialState;
    },
    broadcastState: function (state) {
      window.parent.postMessage({ source: 'game-room-bridge', type: 'state', playerId: playerId, state: state }, '*');
    },
    onState: function (cb) {
      listeners.push(cb);
    },
  };
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'game-room-host' || data.type !== 'state') return;
    for (var i = 0; i < listeners.length; i++) listeners[i](data.state);
  });
})();
</script>`

  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (match) => `${match}${bridgeScript}`)
  }
  return `${bridgeScript}${html}`
}

// Live-updates whenever game_sessions.state changes for this session, so the
// board stays current while the modal is open — no need to leave and reopen it.
export function subscribeGameSessionState(sessionId, { onState, onStatus }) {
  const channel = supabase
    .channel(`game-session-${sessionId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'game_sessions', filter: `id=eq.${sessionId}` },
      (payload) => onState(payload.new.state)
    )
    .subscribe((status) => onStatus?.(status))

  return () => supabase.removeChannel(channel)
}
