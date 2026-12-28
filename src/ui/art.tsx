import { useState } from 'react';
import type { ReactNode } from 'react';
import { type Wrestler, isMasked } from '../engine';

// Procedural, illustrated portraits. Everything derives from the wrestler's id
// and traits, so a portrait never changes between sessions.

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const pick = <T,>(xs: readonly T[], n: number) => xs[n % xs.length];

const SKIN = ['#f6d3b3', '#e8b48c', '#c98c62', '#a8693f', '#7d4a2b', '#5a3420'];
const HAIR = ['#1d1012', '#3b2216', '#6b3b1f', '#b0773a', '#e3c27a', '#d8d2cc', '#9b2b35'];
const GEAR = ['#ff6b57', '#f2b84b', '#8e6cff', '#4fc3c7', '#f7e8e2', '#2b1a40', '#5fd38d', '#e0446a'];
const BACK = ['#2f6f78', '#3b5b8a', '#4a7b6a', '#5a5f8f', '#2d7a8c', '#40607a'];

const SKIN_BY_REGION: Record<string, number[]> = {
  usa: [0, 1, 2, 3, 4, 5], canada: [0, 0, 1, 2], mexico: [1, 2, 2, 3], latam: [1, 2, 3, 4],
  uk: [0, 0, 1, 4], europe: [0, 0, 1, 2], japan: [0, 1, 1], oceania: [1, 2, 3, 4],
};

interface AvatarProps {
  w: Wrestler;
  size?: number;
  /** Draws a championship belt over the shoulder. */
  belt?: boolean;
  ring?: 'available' | 'injured' | 'champion' | null;
  className?: string;
  /** circle (default) or a 4:5 portrait card crop, for select screens. */
  shape?: 'circle' | 'portrait';
}

/** Wrestlers without a photo show a plain grey silhouette instead of the drawn portrait. */
const SILHOUETTES = true;
const SIL_BACK = '#6e6e6e';
const SIL_FIGURE = '#a3a3a3';
const SIL_HAIR = '#8c8c8c';

/** A neutral placeholder: head and shoulders, longer hair and narrower shoulders for women. */
function Silhouette({ female }: { female: boolean }) {
  return female ? (
    <g>
      <path d="M18 29c0-13 6-20 14-20s14 7 14 20v17c-3 2-7 2-9 0H27c-2 2-6 2-9 0z" fill={SIL_HAIR} />
      <path d="M9 64c2-12 11-18 23-18s21 6 23 18z" fill={SIL_FIGURE} />
      <rect x="28" y="36" width="8" height="11" rx="4" fill={SIL_FIGURE} />
      <ellipse cx="32" cy="27" rx="10" ry="12" fill={SIL_FIGURE} />
      <path d="M21 26c0-9 5-14 11-14s11 5 11 14c-3-5-6-7-11-7s-8 2-11 7z" fill={SIL_HAIR} />
    </g>
  ) : (
    <g>
      <path d="M3 64c2-15 13-21 29-21s27 6 29 21z" fill={SIL_FIGURE} />
      <rect x="27" y="35" width="10" height="11" rx="4" fill={SIL_FIGURE} />
      <ellipse cx="32" cy="26" rx="11" ry="12.5" fill={SIL_FIGURE} />
    </g>
  );
}

/** Photo links that failed to load this session: those wrestlers fall back to the drawing. */
const brokenPhotos = new Set<string>();

export function Avatar({ w, size = 40, belt = false, ring = null, className = '', shape = 'circle' }: AvatarProps) {
  const [, setBroken] = useState(0);
  const photo = w.photo && !brokenPhotos.has(w.photo) ? w.photo : undefined;
  const h = hash(w.id);
  const skin = SKIN[pick(SKIN_BY_REGION[w.nationality] ?? [0, 1, 2, 3], h)];
  const hair = pick(HAIR, h >>> 3);
  const gear = pick(GEAR, h >>> 6);
  const gear2 = pick(GEAR, (h >>> 9) + 3);
  const back = pick(BACK, h >>> 12);
  const female = w.gender === 'female';
  const hairStyle = female ? 3 + ((h >>> 15) % 2) : (h >>> 15) % 4; // 0 bald, 1 short, 2 mohawk, 3 long, 4 ponytail
  const beard = !female && (h >>> 18) % 3 === 0;
  const masked = isMasked(w);
  const heel = w.alignment === 'heel';
  const paint = !masked && (w.style === 'hardcore' || w.style === 'entertainer') && (h >>> 20) % 2 === 0;
  const id = `a${w.id}${shape === "portrait" ? "p" : "c"}`;

  return (
    <svg className={`avatar ${shape === 'portrait' ? 'portrait' : ''} ${ring ? `ring-${ring}` : ''} ${className}`}
      width={size} height={shape === 'portrait' ? size * 1.25 : size} viewBox={shape === 'portrait' ? '6.4 0 51.2 64' : '0 0 64 64'}
      preserveAspectRatio="xMidYMid slice" role="img" aria-label={w.name}>
      <defs>
        <clipPath id={`${id}c`}>{shape === 'portrait' ? <rect width="64" height="64" /> : <circle cx="32" cy="32" r="32" />}</clipPath>
        <radialGradient id={`${id}g`} cx="0.35" cy="0.25" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.18" /><stop offset="1" stopColor="#000" stopOpacity="0.12" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="64" height="64" fill={photo || !SILHOUETTES ? back : SIL_BACK} />
        {photo ? (
          <image href={photo} x={shape === 'portrait' ? 6.4 : 0} width={shape === 'portrait' ? 51.2 : 64} height="64" preserveAspectRatio="xMidYMin slice"
            onError={() => { brokenPhotos.add(photo); setBroken((n) => n + 1); }} />
        ) : SILHOUETTES ? <Silhouette female={female} /> : <>
        <circle cx="50" cy="12" r="18" fill={gear} opacity="0.18" />
        {/* shoulders + singlet */}
        <path d="M6 64c2-14 12-20 26-20s24 6 26 20z" fill={skin} />
        <path d="M17 64c1-9 6-14 15-14s14 5 15 14z" fill={gear} />
        <path d="M24 64l3-12h10l3 12z" fill={gear2} opacity="0.55" />
        {/* neck + head */}
        <rect x="27" y="36" width="10" height="10" rx="4" fill={skin} />
        {hairStyle === 3 && !masked && <path d="M17 26c0-12 7-17 15-17s15 5 15 17v18c-3 2-6 2-8 0V28H25v16c-2 2-5 2-8 0z" fill={hair} />}
        <ellipse cx="32" cy="27" rx="11.5" ry="13" fill={masked ? gear : skin} />
        {masked ? (
          <g>
            <path d="M22 22c3-3 6-3 9 0l-1 5c-3 1-6 0-8-2zM42 22c-3-3-6-3-9 0l1 5c3 1 6 0 8-2z" fill={gear2} />
            <ellipse cx="27" cy="25" rx="2.6" ry="1.7" fill="#fff" /><ellipse cx="37" cy="25" rx="2.6" ry="1.7" fill="#fff" />
            <circle cx="27" cy="25.2" r="1.1" fill="#1d1012" /><circle cx="37" cy="25.2" r="1.1" fill="#1d1012" />
            <path d="M32 14l3 5-3 3-3-3z" fill={gear2} />
            <ellipse cx="32" cy="34.5" rx="4" ry="2.4" fill={skin} />
            <path d="M29.5 34.5q2.5 1.6 5 0" stroke="#5a2a20" strokeWidth="1" fill="none" />
          </g>
        ) : (
          <g>
            {hairStyle === 1 && <path d="M20.5 24c0-9 5-12.5 11.5-12.5S43.5 15 43.5 24c-2-4-6-6-11.5-6s-9.5 2-11.5 6z" fill={hair} />}
            {hairStyle === 2 && <path d="M28 21c0-9 2-12 4-12s4 3 4 12c-1-1-3-1.5-4-1.5s-3 .5-4 1.5z" fill={hair} />}
            {(hairStyle === 3 || hairStyle === 4) && <path d="M20.5 25c0-10 5-14 11.5-14s11.5 4 11.5 14c-3-5-7-7-11.5-7S23.5 20 20.5 25z" fill={hair} />}
            {hairStyle === 4 && <circle cx="44" cy="18" r="4" fill={hair} />}
            {paint && <path d="M21 22l22 8v3L21 25z" fill={gear} opacity="0.75" />}
            <path d={heel ? 'M24 22.5l5 1.6M40 22.5l-5 1.6' : 'M24 22.8q2.5-1.4 5 0M35 22.8q2.5-1.4 5 0'} stroke="#2a1512" strokeWidth="1.4" strokeLinecap="round" fill="none" />
            <circle cx="27" cy="26" r="1.3" fill="#2a1512" /><circle cx="37" cy="26" r="1.3" fill="#2a1512" />
            {beard && <path d="M21.5 29c1 9 5 12 10.5 12s9.5-3 10.5-12c-2 4-5 5-10.5 5s-8.5-1-10.5-5z" fill={hair} />}
            <path d={heel ? 'M28.5 34.5q3.5-1.2 7 0' : 'M28.5 33.5q3.5 2.6 7 0'} stroke="#5a2a20" strokeWidth="1.3" strokeLinecap="round" fill="none" />
          </g>
        )}
        </>}
        {belt && !photo && (
          <g>
            <path d="M8 50L56 40l2 8L10 58z" fill="#3a1d10" />
            <ellipse cx="33" cy="49" rx="9" ry="6.5" fill="#f2b84b" stroke="#fff3c4" strokeWidth="0.8" transform="rotate(-11 33 49)" />
            <ellipse cx="33" cy="49" rx="4.5" ry="3.2" fill="#c98a1c" transform="rotate(-11 33 49)" />
          </g>
        )}
        <rect width="64" height="64" fill={`url(#${id}g)`} />
      </g>
    </svg>
  );
}

// ---------- Icons (24px stroke set) ----------

const P: Record<string, ReactNode> = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  alert: <><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.2v.3" /></>,
  grip: <><circle cx="9" cy="6" r="1.2" /><circle cx="15" cy="6" r="1.2" /><circle cx="9" cy="12" r="1.2" /><circle cx="15" cy="12" r="1.2" /><circle cx="9" cy="18" r="1.2" /><circle cx="15" cy="18" r="1.2" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  exit: <><path d="M14 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4" /><path d="M10 8l-4 4 4 4M6 12h9" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /><circle cx="12" cy="12" r="6.6" /></>,
  home: <path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  inbox: <><path d="M4 13l2.5-7h11L20 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" /><path d="M4 13h4.5l1.5 2.5h4l1.5-2.5H20" /></>,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  roster: <><circle cx="9" cy="9" r="3.2" /><path d="M3.5 19c.8-3.4 3-5 5.5-5s4.7 1.6 5.5 5" /><circle cx="16.5" cy="8" r="2.6" /><path d="M15 13.3c2.6-.4 4.8 1 5.5 4.2" /></>,
  tv: <><rect x="3.5" y="6" width="17" height="12" rx="2.5" /><path d="M9 3l3 3 3-3M8 21h8" /></>,
  world: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5S14.5 17.9 12 20.5C9.5 17.9 8.4 15.1 8.4 12S9.5 6.1 12 3.5z" /></>,
  lab: <><path d="M9.5 3.5h5M10.5 3.5v6L5 19a1.3 1.3 0 0 0 1.1 2h11.8a1.3 1.3 0 0 0 1.1-2l-5.5-9.5v-6" /><path d="M7.5 15h9" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  more: <><circle cx="5.5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18.5" cy="12" r="1.6" /></>,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  next: <path d="M9 5l7 7-7 7" />,
  prev: <path d="M15 5l-7 7 7 7" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" /></>,
  chat: <><path d="M4 5.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1z" /><path d="M8 10h8M8 13h5" /></>,
  bookmark: <path d="M7 4h10a1 1 0 0 1 1 1v15.5l-6-4-6 4V5a1 1 0 0 1 1-1z" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  repost: <><path d="M4 9V7.5A2.5 2.5 0 0 1 6.5 5H18l-3-3M20 15v1.5a2.5 2.5 0 0 1-2.5 2.5H6l3 3" /></>,
  trophy: <><path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" /><path d="M7.5 6H4.5a3 3 0 0 0 3 4.5M16.5 6h3a3 3 0 0 1-3 4.5M12 13.5V17M8.5 20.5h7l-.8-3.5H9.3z" /></>,
  school: <><path d="M2.5 9.5L12 5l9.5 4.5L12 14z" /><path d="M6.5 11.5v4.5c1.5 1.5 3.5 2.2 5.5 2.2s4-.7 5.5-2.2v-4.5M21.5 9.5V15" /></>,
  team: <><circle cx="8" cy="8.5" r="2.8" /><circle cx="16" cy="8.5" r="2.8" /><path d="M3 19c.6-3 2.5-4.6 5-4.6 1.6 0 3 .7 4 2 1-1.3 2.4-2 4-2 2.5 0 4.4 1.6 5 4.6" /></>,
  handshake: <><path d="M2.5 8l4-1.5L12 8l5.5-1.5 4 1.5v7l-2.5 1-5.5 4a1.6 1.6 0 0 1-2 0L5 16l-2.5-1z" /><path d="M12 8l-3 3.5c1.4 1.4 3 1 4-.2L18.5 16" /></>,
  broken: <><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /><path d="M12.5 7.5l-2 3.5 3 1.5-2 3.5" /></>,
  laugh: <><circle cx="12" cy="12" r="8.5" /><path d="M7.5 9.8l2-1 1 1.6M16.5 9.8l-2-1-1 1.6M7.5 13.5h9a4.5 4.5 0 0 1-9 0z" /></>,
  pen: <><path d="M4 20l1-4L16 5l3 3L8 19z" /><path d="M14 7l3 3M12 20h8" /></>,
  idea: <><path d="M8.5 14.5A6 6 0 1 1 15.5 14.5c-.7.6-1 1.3-1 2.5h-5c0-1.2-.3-1.9-1-2.5z" /><path d="M10 20.5h4" /></>,
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />,
  belt: <><ellipse cx="12" cy="12" rx="5" ry="4" /><path d="M2 10.5h5M17 10.5h5M2 13.5h5M17 13.5h5" /></>,
};

export function Icon({ name, size = 20, filled = false }: { name: keyof typeof P | string; size?: number; filled?: boolean }) {
  return (
    <svg className="icon-svg" width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

/** Organic stat blob (reference: the layered petal shape around a number). */
export function StatBlob({ value, label, size = 230 }: { value: string; label: string; size?: number }) {
  return (
    <div className="blob" style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id="blobA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8ff3e6" /><stop offset="0.5" stopColor="#0fb5ae" /><stop offset="1" stopColor="#3b7fe0" />
          </linearGradient>
          <linearGradient id="blobB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f5c04f" /><stop offset="1" stopColor="#0b5f73" />
          </linearGradient>
        </defs>
        <path d="M100 14c22 0 30 16 48 22s32 22 30 44-14 30-12 52-16 42-40 44-34-10-52-8-40-8-46-32 8-34 4-54 6-40 26-50 20-18 42-18z" fill="url(#blobA)" opacity="0.9" />
        <path d="M104 30c18 2 24 14 38 20s24 20 22 38-12 24-10 42-14 32-32 34-28-8-42-6-32-8-36-26 6-28 2-44 6-32 22-40 18-20 36-18z" fill="url(#blobB)" opacity="0.55" />
        <circle cx="100" cy="100" r="58" style={{ fill: 'var(--panel)' }} />
      </svg>
      <div className="blob-text"><span className="small">{label}</span><strong>{value}</strong></div>
    </div>
  );
}

/** Square poster tile for a show: colour from its kind, initials of the promotion. */
export function ShowTile({ abbr, kind, flagship, size = 48 }: { abbr: string; kind: string; flagship?: boolean; size?: number }) {
  const cls = flagship ? 'tile-flagship' : kind === 'special' ? 'tile-special' : 'tile-tv';
  return <div className={`show-tile ${cls}`} style={{ width: size, height: size }}><span>{abbr}</span></div>;
}
