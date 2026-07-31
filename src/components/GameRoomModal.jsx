import { useEffect, useState } from 'react'
import { getGameSession } from '../lib/gameSession'
import GameRoom from './GameRoom'

export default function GameRoomModal({ sessionId, playerId, fallbackTitle, fallbackHtml, onClose }) {
  const [session, setSession] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let isMounted = true
    getGameSession(sessionId)
      .then((data) => {
        if (isMounted) setSession(data)
      })
      .catch((err) => {
        if (isMounted) setError(err.message)
      })
    return () => {
      isMounted = false
    }
  }, [sessionId])

  const title = session?.title || fallbackTitle
  const html = session?.html || fallbackHtml

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#fff',
          borderRadius: '12px',
          width: 'min(800px, 100%)',
          height: 'min(680px, 90vh)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
          padding: '12px 16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: '8px',
          }}
        >
          <strong style={{ fontSize: '14px' }}>{title}</strong>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '4px 10px',
              fontSize: '12px',
              cursor: 'pointer',
              color: '#334155',
            }}
          >
            close
          </button>
        </div>
        {error ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626', fontSize: '13px' }}>
            {error}
          </div>
        ) : (
          <GameRoom sessionId={sessionId} title={title} html={html} playerId={playerId} />
        )}
      </div>
    </div>
  )
}
