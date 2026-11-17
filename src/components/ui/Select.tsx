import React, { forwardRef, useId } from 'react';
import { AlertCircle, ChevronsUpDown } from 'lucide-react';

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options?: SelectOption[];
  icon?: React.ReactNode;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, helperText, options, icon, className = '', children, id, ...props }, ref) => {
    const autoId = useId();
    const selectId = id ?? autoId;
    return (
      <div className="w-full">
        {label && <label htmlFor={selectId} className="field-label">{label}</label>}
        <div className="relative">
          {icon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--color-text-muted)' }}>
              {icon}
            </div>
          )}
          <ChevronsUpDown
            size={15}
            aria-hidden
            className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--color-text-muted)' }}
          />
          <select
            ref={ref}
            id={selectId}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || helperText ? `${selectId}-desc` : undefined}
            className={`field ${icon ? 'pl-9' : ''} ${className}`}
            {...props}
          >
            {options ? (
              <>
                <option value="">Seleziona…</option>
                {options.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </>
            ) : (
              children
            )}
          </select>
        </div>
        {error ? (
          <p id={`${selectId}-desc`} className="field-error"><AlertCircle size={13} aria-hidden />{error}</p>
        ) : helperText ? (
          <p id={`${selectId}-desc`} className="field-help">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Select.displayName = 'Select';
