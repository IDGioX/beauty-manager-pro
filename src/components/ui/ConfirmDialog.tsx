import React, { useEffect, useId, useRef } from 'react';
import ReactDOM from 'react-dom';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  variant?: 'danger' | 'warning' | 'info';
}

// Avviso in stile sistema: titolo, messaggio, due scelte. Il fuoco parte da "Annulla", la scelta sicura.
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Conferma',
  cancelText = 'Annulla',
  onConfirm,
  onCancel,
  variant = 'danger',
}) => {
  const titleId = useId();
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCancelRef.current(); }
    };
    document.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('keydown', esc, true);
      previous?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const iconColor = variant === 'danger' ? 'var(--color-danger)' : variant === 'warning' ? 'var(--color-warning)' : 'var(--color-primary)';

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[102] grid place-items-center p-4">
      <div className="glass-backdrop fixed inset-0" onClick={onCancel} aria-hidden />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="glass-thick relative w-full max-w-[340px] rounded-[26px] p-6 text-center animate-glass-in"
      >
        <AlertTriangle size={28} className="mx-auto mb-3" style={{ color: iconColor }} aria-hidden />
        <h2 id={titleId} className="text-[17px] font-semibold">{title}</h2>
        <p className="mt-1.5 text-sm whitespace-pre-line" style={{ color: 'var(--color-text-secondary)' }}>
          {message.replace(/\\n/g, '\n')}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} className="w-full" autoFocus>
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={variant === 'danger' ? 'danger' : 'primary'}
            onClick={() => { onConfirm(); onCancel(); }}
            className="w-full"
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};
