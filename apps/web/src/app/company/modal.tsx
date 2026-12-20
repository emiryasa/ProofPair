import type { ReactNode } from "react";

export function Modal({
  overline,
  title,
  text,
  onClose,
  children,
}: {
  overline: string;
  title: string;
  text: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="company-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="company-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="company-modal-heading">
          <div>
            <span className="company-modal-overline">{overline}</span>
            <h2>{title}</h2>
            <p>{text}</p>
          </div>
          <button type="button" className="company-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
