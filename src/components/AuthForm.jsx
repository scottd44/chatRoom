import { useState } from 'react'
import { supabase } from '../supabase'

export default function AuthForm() {
  const [mode, setMode] = useState('signin') // 'signin' | 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    setLoading(true)

    if (mode === 'signup') {
      const { error: signUpError } = await supabase.auth.signUp({ email, password })
      if (signUpError) {
        setError(signUpError.message)
      } else {
        setInfo('Account created. Check your email to confirm, then sign in.')
      }
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) {
        setError(signInError.message)
      }
    }

    setLoading(false)
  }

  const inputStyle = {
    padding: '12px 14px',
    borderRadius: '10px',
    border: '1px solid #334155',
    backgroundColor: '#161c2c',
    color: '#f1f5f9',
    fontSize: '14.5px',
    outline: 'none',
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100dvh',
        fontFamily: 'var(--sans)',
        background: 'radial-gradient(circle at 20% 15%, #1e1b4b 0%, #0f172a 45%, #0a0e1a 100%)',
        color: '#f1f5f9',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: 'min(360px, 100%)',
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          border: '1px solid rgba(148, 163, 184, 0.15)',
          borderRadius: '20px',
          boxShadow: '0 25px 60px rgba(0,0,0,0.45)',
          padding: '32px 28px',
          backdropFilter: 'blur(12px)',
        }}
      >
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '14px',
            background: 'linear-gradient(155deg, #6366f1, #a855f7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '24px',
            margin: '0 auto 18px',
            boxShadow: '0 8px 20px rgba(99, 102, 241, 0.35)',
          }}
        >
          💬
        </div>

        <h2 style={{ textAlign: 'center', fontSize: '20px', marginBottom: '4px', color: '#f8fafc' }}>
          {mode === 'signup' ? 'Create your account' : 'Welcome back'}
        </h2>
        <p style={{ color: '#94a3b8', fontSize: '13.5px', textAlign: 'center', margin: '0 0 24px' }}>
          1:1 Chat
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={inputStyle}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            style={inputStyle}
          />

          {error && (
            <div style={{ color: '#f87171', fontSize: '13px', background: 'rgba(248,113,113,0.1)', padding: '8px 10px', borderRadius: '8px' }}>
              {error}
            </div>
          )}
          {info && (
            <div style={{ color: '#4ade80', fontSize: '13px', background: 'rgba(74,222,128,0.1)', padding: '8px 10px', borderRadius: '8px' }}>
              {info}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              padding: '12px 14px',
              borderRadius: '10px',
              border: 'none',
              marginTop: '4px',
              background: loading ? '#4338ca' : 'linear-gradient(155deg, #6366f1, #4f46e5)',
              color: '#fff',
              fontSize: '14.5px',
              fontWeight: 600,
              cursor: loading ? 'default' : 'pointer',
              opacity: loading ? 0.75 : 1,
              boxShadow: loading ? 'none' : '0 8px 20px rgba(79, 70, 229, 0.35)',
            }}
          >
            {loading ? 'Please wait...' : mode === 'signup' ? 'Sign up' : 'Sign in'}
          </button>
        </form>

        <button
          onClick={() => {
            setMode(mode === 'signup' ? 'signin' : 'signup')
            setError('')
            setInfo('')
          }}
          style={{
            marginTop: '18px',
            width: '100%',
            background: 'none',
            border: 'none',
            color: '#a5b4fc',
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          {mode === 'signup' ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
        </button>
      </div>
    </div>
  )
}
