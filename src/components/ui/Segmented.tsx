import React from 'react';

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: React.ReactNode; title?: string }[];
  label: string; // nome accessibile del gruppo
  size?: 'sm' | 'md';
  className?: string;
}

// Selettore a segmenti di sistema: binario grigio, segmento scelto bianco in rilievo
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md', className = '' }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={`segmented ${size === 'sm' ? 'segmented-sm' : ''} ${className}`}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          title={opt.title}
          onClick={() => onChange(opt.value)}
          className="segmented-item"
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
