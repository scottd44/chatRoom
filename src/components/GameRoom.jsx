import { useEffect, useMemo, useRef, useState } from 'react'
import { buildLiveGameHtml, subscribeGameSession } from '../lib/gameSession'

// Renders a shared game artifact and relays its `window.gameRoom` state between
// the two players over a Supabase Realtime broadcast channel.
export default function GameRoom({ sessionId, title, html, playerId }) {
  const iframeRef = useRef(null)
  const [connected, setConnected] = useState(false)

  const liveHtml = useMemo(() => buildLiveGameHtml(html, { playerId }), [html, playerId])

  useEffect(() => {
    const { channel, unsubscribe } = subscribeGameSession(sessionId, {
      onPeerState: (payload) => {
        if (payload.playerId === playerId) return
        iframeRef.current?.contentWindow?.postMessage(
          { source: 'game-room-host', type: 'state', playerId: payload.playerId, state: payload.state },
          '*'
        )
      },
      onStatus: (status) => setConnected(status === 'SUBSCRIBED'),
    })

    const handleMessage = (event) => {
      const data = event.data
      if (!data || data.source !== 'game-room-bridge' || data.type !== 'state') return
      channel.send({ type: 'broadcast', event: 'state', payload: { playerId: data.playerId, state: data.state } })
    }
    window.addEventListener('message', handleMessage)

    return () => {
      window.removeEventListener('message', handleMessage)
      unsubscribe()
    }
  }, [sessionId, playerId])

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div
        style={{
          padding: '4px 0 10px',
          fontSize: '12px',
          color: connected ? '#16a34a' : '#94a3b8',
          fontWeight: 600,
        }}
      >
        {connected ? `● Live — playing as ${playerId}` : '○ Connecting...'}
      </div>
      <div style={{ flex: 1, minHeight: 0, borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
        <iframe
          ref={iframeRef}
          title={title}
          srcDoc={liveHtml}
          sandbox="allow-scripts"
          style={{ width: '100%', height: '100%', border: 'none', backgroundColor: '#fff' }}
        />
      </div>
    </div>
  )
}
