export function StatusDot({ color = 'green' }) {
  return <span className={`status-dot ${color}`} aria-hidden="true" />;
}
