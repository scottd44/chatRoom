import { useEffect, useMemo, useRef, useState } from 'react'
import { buildLiveGameHtml, saveGameSessionState, subscribeGameSessionState } from '../lib/gameSession'

// Renders a shared game artifact whose state is persisted on the session row
// and kept in sync live via Postgres realtime — so it stays current whether
// both players are looking at it at once or one opens it after the fact.
export default function GameRoom({ sessionId, title, html, playerId, initialState }) {
  const iframeRef = useRef(null)
  const [connected, setConnected] = useState(false)

  const liveHtml = useMemo(
    () => buildLiveGameHtml(html, { playerId, initialState }),
    [html, playerId, initialState]
  )

  useEffect(() => {
    const unsubscribe = subscribeGameSessionState(sessionId, {
      onState: (state) => {
        iframeRef.current?.contentWindow?.postMessage(
          { source: 'game-room-host', type: 'state', state },
          '*'
        )
      },
      onStatus: (status) => setConnected(status === 'SUBSCRIBED'),
    })

    const handleMessage = (event) => {
      const data = event.data
      if (!data || data.source !== 'game-room-bridge' || data.type !== 'state') return
      saveGameSessionState(sessionId, data.state).catch((err) => console.error('Failed to save game state:', err))
    }
    window.addEventListener('message', handleMessage)

    return () => {
      window.removeEventListener('message', handleMessage)
      unsubscribe()
    }
  }, [sessionId])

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
