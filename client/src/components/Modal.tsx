import { ReactNode, useEffect, useRef } from "react";

/** Fenêtre fermable par Échap ou un clic à côté ; rend le focus à l'élément d'origine. */
export default function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const origin = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); origin?.focus?.(); };
  }, []);
  return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={label} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>{children}</div>;
}
