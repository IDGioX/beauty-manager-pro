import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, XCircle, AlertTriangle, Info } from 'lucide-react';
import { useToastStore, Toast as ToastType, ToastType as ToastVariant } from '../../stores/toastStore';

const ICONS: Record<ToastVariant, { icon: React.ElementType; color: string }> = {
  success: { icon: CheckCircle2, color: 'var(--color-success)' },
  error: { icon: XCircle, color: 'var(--color-danger)' },
  warning: { icon: AlertTriangle, color: 'var(--color-warning)' },
  info: { icon: Info, color: 'var(--color-primary)' },
};

// Notifica di vetro: galleggia sopra la pagina e se ne va da sola
const ToastCard: React.FC<{
  type: ToastVariant;
  title: string;
  message?: string;
  action?: ToastType['action'];
  exiting: boolean;
  onClose: () => void;
}> = ({ type, title, message, action, exiting, onClose }) => {
  const { icon: Icon, color } = ICONS[type];
  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`glass rounded-2xl flex items-start gap-3 pl-4 pr-2 py-3 animate-glass-in transition-[opacity,scale] duration-150 ${exiting ? 'opacity-0 scale-95' : ''}`}
    >
      <Icon size={20} className="shrink-0 mt-px" style={{ color }} aria-hidden />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold whitespace-pre-line">{title.replace(/\\n/g, '\n')}</p>
        {message && <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>{message}</p>}
        {action && (
          <button
            onClick={() => { action.onClick(); onClose(); }}
            className="mt-1.5 text-sm font-semibold"
            style={{ color: 'var(--color-primary)' }}
          >
            {action.label}
          </button>
        )}
      </div>
      <button onClick={onClose} className="icon-button w-7 h-7 shrink-0" aria-label="Chiudi la notifica">
        <X size={14} />
      </button>
    </div>
  );
};

const ToastItem: React.FC<{ toast: ToastType; onRemove: () => void }> = ({ toast, onRemove }) => {
  const [exiting, setExiting] = useState(false);
  const close = () => {
    setExiting(true);
    setTimeout(onRemove, 150);
  };
  return <ToastCard type={toast.type} title={toast.title} message={toast.message} action={toast.action} exiting={exiting} onClose={close} />;
};

/** Notifiche globali (toastStore), in basso a destra */
export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToastStore();
  return (
    <div className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2 w-[360px] max-w-[calc(100vw-2.5rem)] pointer-events-none">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <ToastItem toast={toast} onRemove={() => removeToast(toast.id)} />
        </div>
      ))}
    </div>
  );
};

// Notifica locale usata dalle pagine con il proprio stato (stesso aspetto della globale)
interface LegacyToastProps {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
  duration?: number;
}

export function Toast({ message, type, onClose, duration = 3000 }: LegacyToastProps) {
  useEffect(() => {
    const timer = setTimeout(onClose, type === 'error' ? Math.max(duration, 6000) : duration);
    return () => clearTimeout(timer);
  }, [duration, onClose, type]);

  return (
    <div className="fixed bottom-5 right-5 z-[200] w-[360px] max-w-[calc(100vw-2.5rem)]">
      <ToastCard type={type} title={message} exiting={false} onClose={onClose} />
    </div>
  );
}
