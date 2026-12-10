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

/** Five stars filled to 0-5 (halves allowed), like a scout's rating. */
export function StarRating({ stars, label }: { stars: number; label?: string }) {
  return (
    <span className="star5" role="img" aria-label={label ?? `${stars} out of 5 stars`} title={label ?? `${stars} / 5`}>
      <span className="star5-bg" aria-hidden="true">★★★★★</span>
      <span className="star5-fg" aria-hidden="true" style={{ width: `${(stars / 5) * 100}%` }}>★★★★★</span>
    </span>
  );
}

/** TEW-style change arrow: green up, red down, nothing when flat. The exact change is in the tooltip. */
export function Trend({ d, what = 'Change', min = 1 }: { d: number; what?: string; min?: number }) {
  if (Math.abs(d) < min) return <span className="trend flat" aria-hidden="true" />;
  const up = d > 0;
  const text = `${what}: ${up ? '+' : ''}${Math.round(d * 10) / 10} over the last month`;
  return <span className={`trend ${up ? 'up' : 'down'}`} role="img" aria-label={text} title={text}>{up ? '▲' : '▼'}</span>;
}
