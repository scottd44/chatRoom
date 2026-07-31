import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import AuthForm from './components/AuthForm'
import Sidebar from './components/Sidebar'
import AIStudio from './components/AIStudio'
import ArtifactModal from './components/ArtifactModal'
import GameRoomModal from './components/GameRoomModal'
import AlbumsTab from './components/AlbumsTab'
import AlbumModal from './components/AlbumModal'
import { getOrCreateConversation } from './lib/conversations'
import { useIsMobile } from './lib/useIsMobile'
import { PROVIDER_OPTIONS, getSelectedProvider, setSelectedProvider } from './lib/modelSettings'

function MessageTimestamp({ createdAt, isOwn }) {
  return (
    <div
      style={{
        fontSize: '10.5px',
        opacity: isOwn ? 0.75 : 0.55,
        marginTop: '4px',
        textAlign: 'right',
      }}
    >
      {new Date(createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
    </div>
  )
}

const bubbleBase = {
  maxWidth: '72%',
  padding: '10px 14px',
  fontSize: '14.5px',
  lineHeight: 1.4,
  boxShadow: 'var(--shadow-sm)',
}

function ownBubbleStyle(extra) {
  return {
    ...bubbleBase,
    borderRadius: '18px 18px 4px 18px',
    background: 'linear-gradient(155deg, var(--primary), var(--primary-hover))',
    color: '#fff',
    ...extra,
  }
}

function otherBubbleStyle(extra) {
  return {
    ...bubbleBase,
    borderRadius: '18px 18px 18px 4px',
    background: 'var(--surface)',
    color: 'var(--text-h)',
    border: '1px solid var(--border)',
    ...extra,
  }
}

function RichBubble({ isOwn, senderEmail, icon, title, onOpen, createdAt }) {
  return (
    <div style={isOwn ? ownBubbleStyle() : otherBubbleStyle()}>
      {!isOwn && (
        <div style={{ fontSize: '11px', opacity: 0.65, marginBottom: '4px', fontWeight: 600 }}>
          {senderEmail}
        </div>
      )}
      <div style={{ fontSize: '12.5px', opacity: 0.8, marginBottom: '4px' }}>{icon}</div>
      <div style={{ fontSize: '15px', fontWeight: 600, marginBottom: '10px' }}>{title}</div>
      <button
        onClick={onOpen}
        style={{
          padding: '7px 14px',
          borderRadius: '10px',
          border: 'none',
          backgroundColor: isOwn ? 'rgba(255,255,255,0.2)' : 'var(--primary-soft)',
          color: isOwn ? '#fff' : 'var(--primary)',
          fontSize: '13px',
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        Open
      </button>
      <MessageTimestamp createdAt={createdAt} isOwn={isOwn} />
    </div>
  )
}

function ChatBubble({ message, isOwn, senderEmail, userId }) {
  const [modalOpen, setModalOpen] = useState(false)

  if (message.message_type === 'game') {
    const sessionGone = message.game_session_id == null

    return (
      <div style={{ display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start', marginBottom: '10px' }}>
        <RichBubble
          isOwn={isOwn}
          senderEmail={senderEmail}
          icon="🎮 Live game"
          title={message.artifact_title || 'Untitled game'}
          onOpen={() => setModalOpen(true)}
          createdAt={message.created_at}
        />
        {modalOpen && !sessionGone && (
          <GameRoomModal
            sessionId={message.game_session_id}
            playerId={message.sender_id === userId ? 'host' : 'guest'}
            fallbackTitle={message.artifact_title || 'Untitled game'}
            fallbackHtml={message.artifact_html}
            onClose={() => setModalOpen(false)}
          />
        )}
      </div>
    )
  }

  if (message.message_type === 'artifact') {
    return (
      <div style={{ display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start', marginBottom: '10px' }}>
        <RichBubble
          isOwn={isOwn}
          senderEmail={senderEmail}
          icon="🧩 Interactive widget"
          title={message.artifact_title || 'Untitled widget'}
          onOpen={() => setModalOpen(true)}
          createdAt={message.created_at}
        />
        {modalOpen && (
          <ArtifactModal
            title={message.artifact_title || 'Untitled widget'}
            html={message.artifact_html}
            onClose={() => setModalOpen(false)}
          />
        )}
      </div>
    )
  }

  if (message.message_type === 'album') {
    // albums.id is ON DELETE SET NULL on messages, so a deleted album leaves
    // the shared message behind with nothing to open.
    const albumDeleted = message.album_id == null

    return (
      <div style={{ display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start', marginBottom: '10px' }}>
        {albumDeleted ? (
          <div style={isOwn ? ownBubbleStyle({ opacity: 0.75 }) : otherBubbleStyle({ opacity: 0.75 })}>
            {!isOwn && (
              <div style={{ fontSize: '11px', opacity: 0.65, marginBottom: '4px', fontWeight: 600 }}>
                {senderEmail}
              </div>
            )}
            <div style={{ fontSize: '12.5px', opacity: 0.8, marginBottom: '4px' }}>🖼️ Photo album</div>
            <div style={{ fontSize: '15px', fontWeight: 600 }}>{message.album_title || 'Untitled album'}</div>
            <div style={{ fontSize: '12.5px', opacity: 0.75, marginTop: '4px' }}>No longer available</div>
            <MessageTimestamp createdAt={message.created_at} isOwn={isOwn} />
          </div>
        ) : (
          <RichBubble
            isOwn={isOwn}
            senderEmail={senderEmail}
            icon="🖼️ Photo album"
            title={message.album_title || 'Untitled album'}
            onOpen={() => setModalOpen(true)}
            createdAt={message.created_at}
          />
        )}
        {modalOpen && !albumDeleted && (
          <AlbumModal albumId={message.album_id} onClose={() => setModalOpen(false)} />
        )}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start', marginBottom: '10px' }}>
      <div style={isOwn ? ownBubbleStyle() : otherBubbleStyle()}>
        {!isOwn && (
          <div style={{ fontSize: '11px', opacity: 0.65, marginBottom: '3px', fontWeight: 600 }}>
            {senderEmail}
          </div>
        )}
        <div style={{ wordBreak: 'break-word' }}>{message.content}</div>
        <MessageTimestamp createdAt={message.created_at} isOwn={isOwn} />
      </div>
    </div>
  )
}

function avatarColor(seed) {
  const palette = ['#4f46e5', '#0891b2', '#c026d3', '#ea580c', '#16a34a', '#e11d48']
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash)
  return palette[Math.abs(hash) % palette.length]
}

function Avatar({ email, size = 34 }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: avatarColor(email || '?'),
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: size * 0.42,
        fontWeight: 700,
        flexShrink: 0,
        textTransform: 'uppercase',
      }}
    >
      {(email || '?')[0]}
    </div>
  )
}

function ChatThread({ user, conversationId, otherUser, onBack }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const messagesEndRef = useRef(null)

  useEffect(() => {
    let isMounted = true
    setLoading(true)
    setMessages([])

    async function fetchMessages() {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })

      if (error) {
        console.error('Error fetching messages:', error)
      } else if (isMounted) {
        setMessages(data)
      }
      if (isMounted) setLoading(false)
    }

    fetchMessages()

    const channel = supabase
      .channel(`messages-conversation-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          setMessages((current) => [...current, payload.new])
        }
      )
      .subscribe()

    return () => {
      isMounted = false
      supabase.removeChannel(channel)
    }
  }, [conversationId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async (e) => {
    e.preventDefault()
    const content = draft.trim()
    if (!content) return

    setDraft('')

    const { error } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      sender_id: user.id,
      content,
    })

    if (error) {
      console.error('Error sending message:', error)
    }
  }

  return (
    <>
      <div
        style={{
          padding: '12px 18px',
          borderBottom: '1px solid var(--border)',
          backgroundColor: 'var(--surface)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          flexShrink: 0,
        }}
      >
        {onBack && (
          <button
            onClick={onBack}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '18px',
              cursor: 'pointer',
              padding: '4px',
              color: 'var(--text)',
              lineHeight: 1,
            }}
            aria-label="Back to conversations"
          >
            ←
          </button>
        )}
        <Avatar email={otherUser.email} />
        <div style={{ fontWeight: 600, color: 'var(--text-h)', fontSize: '15px' }}>{otherUser.email}</div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '18px', minWidth: 0 }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: 'var(--muted)', marginTop: '40px' }}>Loading messages...</div>
        ) : messages.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--muted)', marginTop: '40px' }}>
            <div style={{ fontSize: '28px', marginBottom: '8px' }}>👋</div>
            No messages yet. Say hi!
          </div>
        ) : (
          messages.map((message) => (
            <ChatBubble
              key={message.id}
              message={message}
              isOwn={message.sender_id === user.id}
              senderEmail={otherUser.email}
              userId={user.id}
            />
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={handleSend}
        style={{
          display: 'flex',
          gap: '10px',
          padding: '12px 16px',
          paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
          borderTop: '1px solid var(--border)',
          backgroundColor: 'var(--surface)',
          flexShrink: 0,
        }}
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message..."
          style={{
            flex: 1,
            padding: '11px 16px',
            borderRadius: '999px',
            border: '1px solid var(--border)',
            backgroundColor: 'var(--surface-2)',
            color: 'var(--text-h)',
            fontSize: '15px',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '50%',
            border: 'none',
            backgroundColor: draft.trim() ? 'var(--primary)' : 'var(--border)',
            color: '#fff',
            fontSize: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: draft.trim() ? 'pointer' : 'default',
            flexShrink: 0,
          }}
          aria-label="Send message"
        >
          ➤
        </button>
      </form>
    </>
  )
}

function MainApp({ user }) {
  const [activeConversation, setActiveConversation] = useState(null) // { id, otherUser }
  const [switching, setSwitching] = useState(false)
  const isMobile = useIsMobile()

  const handleSelectPerson = async (person) => {
    setSwitching(true)
    try {
      const conversationId = await getOrCreateConversation(user.id, person.id)
      setActiveConversation({ id: conversationId, otherUser: person })
    } catch (err) {
      console.error('Error opening conversation:', err)
    } finally {
      setSwitching(false)
    }
  }

  const showSidebar = !isMobile || !activeConversation
  const showThread = !isMobile || !!activeConversation

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      {showSidebar && (
        <Sidebar
          currentUserId={user.id}
          activeUserId={activeConversation?.otherUser.id}
          onSelectPerson={handleSelectPerson}
          fullWidth={isMobile}
        />
      )}

      {showThread && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, backgroundColor: 'var(--bg)' }}>
          {switching ? (
            <div style={{ margin: 'auto', color: 'var(--muted)' }}>Opening conversation...</div>
          ) : activeConversation ? (
            <ChatThread
              user={user}
              conversationId={activeConversation.id}
              otherUser={activeConversation.otherUser}
              onBack={isMobile ? () => setActiveConversation(null) : undefined}
            />
          ) : (
            <div style={{ margin: 'auto', color: 'var(--muted)', textAlign: 'center' }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>💬</div>
              Pick someone on the left to start chatting.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function TabButton({ label, active, onClick, fill }) {
  return (
    <button
      onClick={onClick}
      style={{
        flex: fill ? 1 : 'none',
        padding: '7px 16px',
        borderRadius: '10px',
        border: 'none',
        backgroundColor: active ? 'var(--primary)' : 'transparent',
        color: active ? '#fff' : '#cbd5e1',
        fontSize: '13.5px',
        fontWeight: 600,
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  )
}

function App() {
  const [session, setSession] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [activeTab, setActiveTab] = useState('chat') // 'chat' | 'studio' | 'albums'
  const [aiProvider, setAiProvider] = useState(getSelectedProvider())
  const isMobile = useIsMobile()

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setCheckingSession(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  if (checkingSession) {
    return null
  }

  if (!session) {
    return <AuthForm />
  }

  const user = session.user

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        backgroundColor: 'var(--bg)',
      }}
    >
      <header
        style={{
          padding: isMobile ? '10px 14px' : '12px 20px',
          paddingTop: isMobile ? 'max(10px, env(safe-area-inset-top))' : '12px',
          background: 'linear-gradient(135deg, #0f172a, #1e1b4b)',
          color: '#fff',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          flexShrink: 0,
          boxShadow: '0 2px 10px rgba(0,0,0,0.15)',
          position: 'relative',
          zIndex: 5,
        }}
      >
        <strong style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', letterSpacing: '0.01em' }}>
          <span
            style={{
              width: '26px',
              height: '26px',
              borderRadius: '8px',
              background: 'linear-gradient(155deg, var(--primary), #a855f7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
              flexShrink: 0,
            }}
          >
            💬
          </span>
          {!isMobile && '1:1 Chat'}
        </strong>

        <div
          style={{
            display: 'flex',
            gap: '6px',
            order: isMobile ? 3 : 0,
            width: isMobile ? '100%' : 'auto',
            backgroundColor: 'rgba(255,255,255,0.06)',
            padding: '4px',
            borderRadius: '12px',
          }}
        >
          <TabButton label="Chat" active={activeTab === 'chat'} onClick={() => setActiveTab('chat')} fill={isMobile} />
          <TabButton
            label="AI Studio"
            active={activeTab === 'studio'}
            onClick={() => setActiveTab('studio')}
            fill={isMobile}
          />
          <TabButton
            label="Albums"
            active={activeTab === 'albums'}
            onClick={() => setActiveTab('albums')}
            fill={isMobile}
          />
        </div>

        <span style={{ fontSize: '13px', opacity: 0.9, display: 'flex', alignItems: 'center', gap: '10px' }}>
          {!isMobile && user.email}
          <select
            value={aiProvider}
            onChange={(e) => {
              setSelectedProvider(e.target.value)
              setAiProvider(e.target.value)
            }}
            title="AI model used for AI Studio and Album generation"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.15)',
              color: '#e2e8f0',
              borderRadius: '8px',
              padding: '5px 8px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 500,
            }}
          >
            {PROVIDER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} style={{ color: '#0f172a' }}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => supabase.auth.signOut()}
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.15)',
              color: '#e2e8f0',
              borderRadius: '8px',
              padding: '5px 10px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 500,
            }}
          >
            Sign out
          </button>
        </span>
      </header>

      {activeTab === 'chat' ? (
        <MainApp user={user} />
      ) : activeTab === 'studio' ? (
        <AIStudio user={user} />
      ) : (
        <AlbumsTab user={user} />
      )}
    </div>
  )
}

export default App
