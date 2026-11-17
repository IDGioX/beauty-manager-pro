import React, { forwardRef, useId } from 'react';
import { AlertCircle } from 'lucide-react';

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, helperText, className = '', id, ...props }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    return (
      <div className="w-full">
        {label && <label htmlFor={inputId} className="field-label">{label}</label>}
        <textarea
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || helperText ? `${inputId}-desc` : undefined}
          className={`field ${className}`}
          {...props}
        />
        {error ? (
          <p id={`${inputId}-desc`} className="field-error"><AlertCircle size={13} aria-hidden />{error}</p>
        ) : helperText ? (
          <p id={`${inputId}-desc`} className="field-help">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
