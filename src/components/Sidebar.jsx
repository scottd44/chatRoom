import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

function avatarColor(seed) {
  const palette = ['#4f46e5', '#0891b2', '#c026d3', '#ea580c', '#16a34a', '#e11d48']
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash)
  return palette[Math.abs(hash) % palette.length]
}

export default function Sidebar({ currentUserId, activeUserId, onSelectPerson, fullWidth }) {
  const [profiles, setProfiles] = useState([])
  const [hoveredId, setHoveredId] = useState(null)

  useEffect(() => {
    let isMounted = true

    async function fetchProfiles() {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, created_at')
        .neq('id', currentUserId)
        .order('email', { ascending: true })

      if (!error && isMounted) {
        setProfiles(data)
      }
    }

    fetchProfiles()

    const channel = supabase
      .channel('profiles-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'profiles' },
        (payload) => {
          if (payload.new.id === currentUserId) return
          setProfiles((current) => [...current, payload.new])
        }
      )
      .subscribe()

    return () => {
      isMounted = false
      supabase.removeChannel(channel)
    }
  }, [currentUserId])

  return (
    <div
      style={{
        width: fullWidth ? '100%' : '260px',
        flexShrink: 0,
        borderRight: fullWidth ? 'none' : '1px solid var(--border)',
        backgroundColor: 'var(--surface)',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          padding: '16px 18px 10px',
          fontSize: '11.5px',
          fontWeight: 700,
          color: 'var(--muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
        }}
      >
        People
      </div>
      {profiles.length === 0 ? (
        <div style={{ padding: '4px 18px 16px', fontSize: '13px', color: 'var(--muted)' }}>
          No one else has signed up yet.
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: '0 8px 8px' }}>
          {profiles.map((p) => {
            const active = p.id === activeUserId
            const hovered = p.id === hoveredId
            return (
              <li key={p.id} style={{ marginBottom: '2px' }}>
                <button
                  onClick={() => onSelectPerson(p)}
                  onMouseEnter={() => setHoveredId(p.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    textAlign: 'left',
                    padding: '9px 10px',
                    borderRadius: '10px',
                    border: 'none',
                    background: active ? 'var(--primary-soft)' : hovered ? 'var(--surface-2)' : 'transparent',
                    color: active ? 'var(--primary)' : 'var(--text-h)',
                    fontSize: '14px',
                    fontWeight: active ? 600 : 500,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      background: avatarColor(p.email || '?'),
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      flexShrink: 0,
                      textTransform: 'uppercase',
                    }}
                  >
                    {(p.email || '?')[0]}
                  </div>
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {p.email}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
