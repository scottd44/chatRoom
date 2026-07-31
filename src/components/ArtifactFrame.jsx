export default function ArtifactFrame({ html, style }) {
  return (
    <iframe
      title="artifact-preview"
      srcDoc={html}
      sandbox="allow-scripts"
      style={{
        width: '100%',
        height: '100%',
        border: 'none',
        backgroundColor: '#fff',
        ...style,
      }}
    />
  )
}
