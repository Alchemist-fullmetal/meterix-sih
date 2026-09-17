export function Brand({ sub = 'Legal Metrology' }: { sub?: string }) {
  return (
    <span className="brand-lockup">
      <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
      <span className="brand-name">Meterix</span>
      <span className="brand-sub">{sub}</span>
    </span>
  );
}
