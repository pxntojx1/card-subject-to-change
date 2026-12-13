import { useCountUp } from './motion';
import type { ReactNode } from 'react';
import { grade, starsLabel } from '../engine';

/** 0-100 value with a colour scale. */
export function Score({ value, letter = false }: { value: number; letter?: boolean }) {
  const tier = value >= 85 ? 's' : value >= 70 ? 'a' : value >= 55 ? 'b' : value >= 40 ? 'c' : 'd';
  return <span className={`score tier-${tier}`}>{letter ? grade(value) : Math.round(value)}</span>;
}

/** A score that counts up when it appears (results, reveals). */
export function CountScore({ value }: { value: number }) {
  const tier = value >= 85 ? 's' : value >= 70 ? 'a' : value >= 55 ? 'b' : value >= 40 ? 'c' : 'd';
  const ref = useCountUp<HTMLSpanElement>(Math.round(value));
  return <span ref={ref} className={`score tier-${tier}`}>{Math.round(value)}</span>;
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

/** Football Manager-style progress arrow: a solid green arrow up or red arrow down beside the number, nothing when flat. The exact change is in the tooltip. */
export function Trend({ d, what = 'Change', min = 1 }: { d: number; what?: string; min?: number }) {
  if (Math.abs(d) < min) return <span className="trend flat" aria-hidden="true" />;
  const up = d > 0;
  const text = `${what}: ${up ? '+' : ''}${Math.round(d * 10) / 10} over the last month`;
  return (
    <span className={`trend ${up ? 'up' : 'down'}`} role="img" aria-label={text} title={text}>
      <svg viewBox="0 0 10 12" width="10" height="12" aria-hidden="true">
        <path d={up ? 'M5 0 L10 5.5 H6.6 V12 H3.4 V5.5 H0 Z' : 'M5 12 L10 6.5 H6.6 V0 H3.4 V6.5 H0 Z'} fill="currentColor" />
      </svg>
    </span>
  );
}
