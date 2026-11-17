import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  style?: React.CSSProperties;
}

// Superficie di contenuto: opaca, senza ombra a riposo
export const Card: React.FC<CardProps> = ({ children, className = '', hover = false, style }) => (
  <div
    className={`surface ${hover ? 'cursor-pointer hover:bg-[var(--card-hover)] transition-colors' : ''} ${className}`}
    style={style}
  >
    {children}
  </div>
);
