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
    .select('id, host_id, guest_id, title, html')
    .eq('id', sessionId)
    .single()

  if (error) throw error
  return data
}

// Injects a `window.gameRoom` bridge into the generated document so a game's own
// script can opt into syncing state with the other player, without us having to
// parse/rewrite arbitrary AI-generated game logic.
//
// Bridge API available inside the iframe:
//   gameRoom.playerId          'host' | 'guest'
//   gameRoom.isHost            boolean
//   gameRoom.broadcastState(state)   send a JSON-serializable state update to the peer
//   gameRoom.onState(callback)       callback(state) fires whenever the peer sends one
export function buildLiveGameHtml(html, { playerId }) {
  const bridgeScript = `
<script>
(function () {
  var playerId = ${JSON.stringify(playerId)};
  var listeners = [];
  window.gameRoom = {
    playerId: playerId,
    isHost: playerId === 'host',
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
    if (data.playerId === playerId) return;
    for (var i = 0; i < listeners.length; i++) listeners[i](data.state);
  });
})();
</script>`

  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (match) => `${match}${bridgeScript}`)
  }
  return `${bridgeScript}${html}`
}

// Wire up a Supabase Realtime broadcast channel that relays gameRoom state
// between the two peers in a session. Returns { channel, unsubscribe } — use
// channel.send({ type: 'broadcast', event: 'state', payload }) to broadcast,
// so both peers share the exact same joined channel instance.
export function subscribeGameSession(sessionId, { onPeerState, onStatus }) {
  const channel = supabase
    .channel(`game-session-${sessionId}`)
    .on('broadcast', { event: 'state' }, ({ payload }) => onPeerState(payload))
    .subscribe((status) => onStatus?.(status))

  return { channel, unsubscribe: () => supabase.removeChannel(channel) }
}
