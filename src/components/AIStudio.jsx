import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { streamGenerateArtifact } from '../lib/gemini'
import { getOrCreateConversation } from '../lib/conversations'
import { loadStudioHistory, saveGeneration } from '../lib/studioHistory'
import { createGameSession } from '../lib/gameSession'
import { useIsMobile } from '../lib/useIsMobile'
import ArtifactFrame from './ArtifactFrame'

export default function AIStudio({ user }) {
  const isMobile = useIsMobile()
  const [prompt, setPrompt] = useState('')
  const [history, setHistory] = useState([]) // [{ role, text }] sent back to Gemini for context
  const [transcript, setTranscript] = useState([]) // [{ id, role, text }|{ id, role: 'model', title, html }]
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [activeArtifact, setActiveArtifact] = useState(null) // { title, html } shown in the preview pane
  const [profiles, setProfiles] = useState([])
  const [targetUserId, setTargetUserId] = useState('')
  const [sharing, setSharing] = useState(false)
  const [shared, setShared] = useState(false)
  const [liveShare, setLiveShare] = useState(true)
  const [mobileView, setMobileView] = useState('chat') // 'chat' | 'preview' — mobile only

  const transcriptEndRef = useRef(null)
  const streamBoxRef = useRef(null)

  useEffect(() => {
    async function fetchProfiles() {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email')
        .neq('id', user.id)
        .order('email', { ascending: true })

      if (!error) setProfiles(data)
    }
    fetchProfiles()
  }, [user.id])

  useEffect(() => {
    let isMounted = true
    async function restoreHistory() {
      try {
        const restored = await loadStudioHistory(user.id)
        if (!isMounted) return
        setTranscript(restored.transcript)
        setHistory(restored.history)
        setActiveArtifact(restored.activeArtifact)
      } catch (err) {
        if (isMounted) setError(err.message)
      } finally {
        if (isMounted) setHistoryLoaded(true)
      }
    }
    restoreHistory()
    return () => {
      isMounted = false
    }
  }, [user.id])

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcript, generating])

  useEffect(() => {
    if (streamBoxRef.current) {
      streamBoxRef.current.scrollTop = streamBoxRef.current.scrollHeight
    }
  }, [streamingText])

  const handleGenerate = async (e) => {
    e.preventDefault()
    const trimmedPrompt = prompt.trim()
    if (!trimmedPrompt || generating) return

    setPrompt('')
    setError('')
    setShared(false)
    setGenerating(true)
    setStreamingText('')
    setTranscript((current) => [...current, { id: crypto.randomUUID(), role: 'user', text: trimmedPrompt }])

    try {
      const result = await streamGenerateArtifact({
        history,
        prompt: trimmedPrompt,
        currentHtml: activeArtifact?.html,
        onDelta: (_delta, fullText) => setStreamingText(fullText),
      })

      setHistory((current) => [
        ...current,
        { role: 'user', text: trimmedPrompt },
        { role: 'model', text: result.synthesizedText },
      ])
      setTranscript((current) => [
        ...current,
        { id: crypto.randomUUID(), role: 'model', title: result.title, html: result.html, type: result.type },
      ])
      setActiveArtifact({ title: result.title, html: result.html })
      if (isMobile) setMobileView('preview')

      try {
        await saveGeneration(user.id, {
          prompt: trimmedPrompt,
          title: result.title,
          html: result.html,
          type: result.type,
          synthesizedText: result.synthesizedText,
        })
      } catch (saveErr) {
        // Non-fatal: the widget still generated fine, it just won't survive a reload.
        console.error('Failed to save Studio generation:', saveErr)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setGenerating(false)
      setStreamingText('')
    }
  }

  const handleShare = async () => {
    if (!activeArtifact || !targetUserId || sharing) return

    setSharing(true)
    setError('')

    try {
      const conversationId = await getOrCreateConversation(user.id, targetUserId)

      if (liveShare) {
        const sessionId = await createGameSession({
          hostId: user.id,
          guestId: targetUserId,
          title: activeArtifact.title,
          html: activeArtifact.html,
        })
        const { error: insertError } = await supabase.from('messages').insert({
          conversation_id: conversationId,
          sender_id: user.id,
          message_type: 'game',
          content: `Invited you to play live: ${activeArtifact.title}`,
          artifact_title: activeArtifact.title,
          artifact_html: activeArtifact.html,
          game_session_id: sessionId,
        })
        if (insertError) throw insertError
      } else {
        const { error: insertError } = await supabase.from('messages').insert({
          conversation_id: conversationId,
          sender_id: user.id,
          message_type: 'artifact',
          content: `Shared an interactive widget: ${activeArtifact.title}`,
          artifact_title: activeArtifact.title,
          artifact_html: activeArtifact.html,
        })
        if (insertError) throw insertError
      }

      setShared(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSharing(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {isMobile && (
        <div
          style={{
            display: 'flex',
            flexShrink: 0,
            borderBottom: '1px solid #e2e8f0',
            backgroundColor: '#fff',
          }}
        >
          {[
            { id: 'chat', label: 'Chat' },
            { id: 'preview', label: activeArtifact ? '▶ Preview' : 'Preview' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setMobileView(tab.id)}
              style={{
                flex: 1,
                padding: '12px 8px',
                border: 'none',
                borderBottom: mobileView === tab.id ? '2px solid #2563eb' : '2px solid transparent',
                background: 'none',
                color: mobileView === tab.id ? '#2563eb' : '#64748b',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', flex: 1, minHeight: 0 }}>
      <div
        style={{
          display: isMobile && mobileView !== 'chat' ? 'none' : 'flex',
          width: isMobile ? '100%' : '380px',
          height: isMobile ? '100%' : 'auto',
          flexShrink: 0,
          borderRight: isMobile ? 'none' : '1px solid #e2e8f0',
          backgroundColor: '#fff',
          flexDirection: 'column',
          minHeight: 0,
        }}
      >
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {!historyLoaded && (
            <div style={{ color: '#94a3b8', fontSize: '13px' }}>Loading history...</div>
          )}

          {historyLoaded && transcript.length === 0 && !generating && (
            <div style={{ color: '#94a3b8', fontSize: '13px' }}>
              Describe a widget below and watch it get built live.
            </div>
          )}

          {transcript.map((entry) =>
            entry.role === 'user' ? (
              <div
                key={entry.id}
                style={{
                  alignSelf: 'flex-end',
                  maxWidth: '85%',
                  padding: '8px 12px',
                  borderRadius: '12px',
                  backgroundColor: '#2563eb',
                  color: '#fff',
                  fontSize: '14px',
                  wordBreak: 'break-word',
                }}
              >
                {entry.text}
              </div>
            ) : (
              <div
                key={entry.id}
                style={{
                  alignSelf: 'flex-start',
                  maxWidth: '90%',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  backgroundColor: '#f1f5f9',
                  fontSize: '13px',
                }}
              >
                <div style={{ fontWeight: 'bold', marginBottom: '6px' }}>
                  {entry.type === 'edit' ? '✏️' : '🧩'} {entry.title}
                </div>
                <button
                  onClick={() => setActiveArtifact({ title: entry.title, html: entry.html })}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    fontSize: '12px',
                    cursor: 'pointer',
                    color: '#2563eb',
                  }}
                >
                  View in preview
                </button>
              </div>
            )
          )}

          {generating && (
            <div
              ref={streamBoxRef}
              style={{
                alignSelf: 'flex-start',
                maxWidth: '95%',
                width: '100%',
                borderRadius: '12px',
                backgroundColor: '#0f172a',
                color: '#4ade80',
                fontSize: '11px',
                fontFamily: 'monospace',
                padding: '10px 12px',
                maxHeight: '200px',
                overflowY: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                scrollBehavior: 'auto',
              }}
            >
              {streamingText || 'thinking...'}
              <span style={{ opacity: 0.6 }}>▍</span>
            </div>
          )}

          <div ref={transcriptEndRef} />
        </div>

        {error && (
          <div style={{ padding: '0 16px 8px', color: '#dc2626', fontSize: '13px' }}>{error}</div>
        )}

        {activeArtifact && (
          <div
            style={{
              padding: '12px 16px',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <select
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            >
              <option value="">Share to...</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.email}
                </option>
              ))}
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: '#475569' }}>
              <input type="checkbox" checked={liveShare} onChange={(e) => setLiveShare(e.target.checked)} />
              Play live together (syncs game state in real time)
            </label>
            <button
              onClick={handleShare}
              disabled={!targetUserId || sharing}
              style={{
                padding: '8px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#16a34a',
                color: '#fff',
                fontSize: '13px',
                cursor: !targetUserId || sharing ? 'default' : 'pointer',
                opacity: !targetUserId || sharing ? 0.7 : 1,
              }}
            >
              {sharing ? 'Sharing...' : liveShare ? 'Invite to Play Live' : 'Share to Chat'}
            </button>
            {shared && (
              <div style={{ color: '#16a34a', fontSize: '12px' }}>
                {liveShare ? 'Invite sent!' : 'Shared!'}
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={handleGenerate}
          style={{ display: 'flex', gap: '8px', padding: '12px 16px', borderTop: '1px solid #e2e8f0' }}
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              transcript.length === 0 ? 'e.g. a pomodoro timer' : 'e.g. make the buttons bigger'
            }
            disabled={generating}
            style={{
              flex: 1,
              padding: '10px 12px',
              borderRadius: '20px',
              border: '1px solid #cbd5e1',
              fontSize: '14px',
              outline: 'none',
            }}
          />
          <button
            type="submit"
            disabled={generating || !prompt.trim()}
            style={{
              padding: '10px 16px',
              borderRadius: '20px',
              border: 'none',
              backgroundColor: '#2563eb',
              color: '#fff',
              fontSize: '14px',
              cursor: generating || !prompt.trim() ? 'default' : 'pointer',
              opacity: generating || !prompt.trim() ? 0.7 : 1,
            }}
          >
            {generating ? '...' : 'Send'}
          </button>
        </form>
      </div>

      <div
        style={{
          display: isMobile && mobileView !== 'preview' ? 'none' : 'flex',
          flex: 1,
          padding: isMobile ? '0' : '16px',
          backgroundColor: '#f8fafc',
          minWidth: 0,
          minHeight: 0,
        }}
      >
        {activeArtifact ? (
          <div
            style={{
              height: '100%',
              width: '100%',
              borderRadius: isMobile ? 0 : '12px',
              overflow: 'hidden',
              border: isMobile ? 'none' : '1px solid #e2e8f0',
              backgroundColor: '#fff',
            }}
          >
            <ArtifactFrame html={activeArtifact.html} />
          </div>
        ) : (
          <div
            style={{
              height: '100%',
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94a3b8',
              textAlign: 'center',
              padding: '16px',
            }}
          >
            {generating ? 'Building your widget...' : 'Your generated widget preview will appear here.'}
          </div>
        )}
      </div>
      </div>
    </div>
  )
}
