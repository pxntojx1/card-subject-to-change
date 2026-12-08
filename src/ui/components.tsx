import type { ReactNode } from 'react';
import { grade, starsLabel } from '../engine';

/** 0-100 value with a colour scale. */
export function Score({ value, letter = false }: { value: number; letter?: boolean }) {
  const tier = value >= 85 ? 's' : value >= 70 ? 'a' : value >= 55 ? 'b' : value >= 40 ? 'c' : 'd';
  return <span className={`score tier-${tier}`}>{letter ? grade(value) : Math.round(value)}</span>;
}

export function Stars({ rating }: { rating: number }) {
  return <span className="stars" title={`${rating.toFixed(1)} / 100`}>{starsLabel(rating)}</span>;
}

export function Panel({ title, children, actions, wide }: { title: string; children: ReactNode; actions?: ReactNode; wide?: boolean }) {
  return (
    <section className={`panel ${wide ? 'wide' : ''}`}>
      <div className="panel-head"><h3>{title}</h3>{actions}</div>
      {children}
    </section>
  );
}

export function Bar({ value, max = 100 }: { value: number; max?: number }) {
  return <div className="bar"><div style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} /></div>;
}
