import { useIsMobile } from '../lib/useIsMobile'
import ArtifactFrame from './ArtifactFrame'

export default function ArtifactModal({ title, html, onClose }) {
  const isMobile = useIsMobile()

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
        padding: isMobile ? 0 : '20px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#fff',
          borderRadius: isMobile ? 0 : '12px',
          width: isMobile ? '100%' : 'min(720px, 100%)',
          height: isMobile ? '100dvh' : 'min(620px, 90vh)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: isMobile ? 'none' : '0 20px 60px rgba(0, 0, 0, 0.3)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '12px 16px',
            paddingTop: isMobile ? 'max(12px, env(safe-area-inset-top))' : '12px',
            borderBottom: '1px solid #e2e8f0',
            flexShrink: 0,
          }}
        >
          <strong style={{ fontSize: '14px' }}>{title}</strong>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '13px',
              cursor: 'pointer',
              color: '#334155',
            }}
          >
            close
          </button>
        </div>
        <div style={{ flex: 1, minHeight: 0, paddingBottom: isMobile ? 'env(safe-area-inset-bottom)' : 0 }}>
          <ArtifactFrame html={html} />
        </div>
      </div>
    </div>
  )
}
