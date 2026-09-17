import { useEffect } from 'react';

interface ModalProps {
  title: string;
  subtitle?: string;
  className?: string;
  children: React.ReactNode;
  onClose: () => void;
}

export function Modal({ title, subtitle, className = '', children, onClose }: ModalProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event: React.MouseEvent<HTMLDivElement>) => { if (event.currentTarget === event.target) onClose(); }}>
      <section className={`modal ${className}`} role="dialog" aria-modal="true">
        <header className="modal-head">
          <div><h2>{title}</h2>{subtitle ? <div className="muted small">{subtitle}</div> : null}</div>
          <button className="close" type="button" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="modal-body">{children}</div>
      </section>
    </div>
  );
}
