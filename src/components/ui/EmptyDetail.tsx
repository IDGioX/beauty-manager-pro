import React from 'react';

// Lato destro della vista divisa quando non è scelto nulla, come in Contatti e Mail
export const EmptyDetail: React.FC<{ icon: React.ElementType; title: string; text?: string }> = ({ icon: Icon, title, text }) => (
  <div className="flex-1 min-w-0 grid place-items-center p-8 text-center" style={{ background: 'var(--card-bg)', boxShadow: 'inset 0.5px 0 0 var(--glass-border)' }}>
    <div>
      <Icon size={36} strokeWidth={1.5} className="mx-auto mb-3" style={{ color: 'var(--color-text-muted)' }} aria-hidden />
      <p className="text-[17px] font-semibold" style={{ color: 'var(--color-text-secondary)' }}>{title}</p>
      {text && <p className="text-sm mt-1 max-w-[34ch]" style={{ color: 'var(--color-text-muted)' }}>{text}</p>}
    </div>
  </div>
);
