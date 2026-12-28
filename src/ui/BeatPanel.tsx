import type { ReactNode } from 'react';
import { type MatchBeat, type SegmentBeats, type World, topSide, type TalkSegment, castOf } from '../engine';
import { Avatar, Icon } from './art';

export type BeatKey = 'open' | 'about' | 'end';

/** Where a figure stands in a panel, and how. */
type Fig = { ids: string[]; at: string };

const SUBJECT_ICON: Record<SegmentBeats['about'], string> = { self: 'star', title: 'belt', match: '', personal: 'broken', mock: 'laugh', respect: 'handshake', hype: 'calendar' };

/** Who appears in a panel. Each beat has its own staging: who is close, who is down, who comes from behind. */
function scene(beat: BeatKey, b: SegmentBeats, seg: TalkSegment): { figs: Fig[]; burst?: boolean; prop?: ReactNode } {
  const { a, b: other, savers } = castOf(seg);
  const top = topSide(seg) === 1 ? other : a;
  const under = topSide(seg) === 1 ? a : other;
  if (beat === 'open') {
    switch (b.open) {
      case 'interrupted': return { figs: [{ ids: a, at: 'left dim' }, { ids: other, at: 'right big' }] };
      case 'face': return { figs: [{ ids: a, at: 'left' }, { ids: other, at: 'right' }] };
      case 'ambush': return { figs: [{ ids: other, at: 'right falling' }, { ids: a, at: 'left lunge' }], burst: true };
      case 'return': return { figs: [{ ids: a, at: 'mid big shadowed' }] };
      default: return { figs: [{ ids: a, at: 'mid big' }] };
    }
  }
  if (beat === 'about') {
    return { figs: [{ ids: a, at: 'left big' }], prop: <span className="beat-bubble">{b.about === 'match' ? 'VS' : <Icon name={SUBJECT_ICON[b.about]} size={30} />}</span> };
  }
  switch (b.end) {
    case 'last_word': return other.length ? { figs: [{ ids: under, at: 'right dim' }, { ids: top, at: 'left big' }] } : { figs: [{ ids: a, at: 'mid big' }], prop: <span className="beat-prop low"><Icon name="mic" size={26} /></span> };
    case 'staredown': return { figs: [{ ids: a, at: 'left close big' }, { ids: other, at: 'right close big' }] };
    case 'walk_off': return { figs: [{ ids: other, at: 'left' }, { ids: a, at: 'right leaving' }] };
    case 'challenge': return { figs: [{ ids: a, at: 'left' }, { ids: other, at: 'right' }], prop: <span className="beat-versus">VS</span> };
    case 'signing': return { figs: [{ ids: a, at: 'left' }, { ids: other, at: 'right' }], prop: <span className="beat-table"><Icon name="pen" size={20} /></span> };
    case 'stand_tall': return { figs: [{ ids: under, at: 'right down' }, { ids: top, at: 'left big' }] };
    case 'sneak': return { figs: [{ ids: top, at: 'right behind' }, { ids: under, at: 'left falling' }], burst: true };
    case 'brawl': return { figs: [{ ids: a, at: 'left lunge' }, { ids: other, at: 'right lunge' }], burst: true };
    case 'save': return { figs: [{ ids: under, at: 'mid down' }, { ids: top, at: 'left backing' }, { ids: savers, at: 'right big' }] };
    case 'betray': return { figs: [{ ids: top, at: 'left big' }, { ids: under, at: 'right falling' }], burst: true };
  }
}

/** The same for a match: who is on top, who is down, and what the moment was. */
function matchScene(b: MatchBeat, belt: boolean): { figs: Fig[]; burst?: boolean; prop?: ReactNode } {
  const { who, on } = b;
  const word = (t: string) => <span className="beat-shout">{t}</span>;
  if (b.beat === 'start') {
    switch (b.id) {
      case 'brawl': return { figs: [{ ids: who, at: 'left lunge' }, { ids: on, at: 'right lunge' }], burst: true };
      case 'power': return { figs: [{ ids: who, at: 'left close big' }, { ids: on, at: 'right close big' }] };
      case 'chaos': return { figs: [{ ids: on, at: 'right lunge' }, { ids: who, at: 'left lunge' }], burst: true };
      default: return { figs: [{ ids: who, at: 'left' }, { ids: on, at: 'right' }], prop: belt ? <span className="beat-belt"><Icon name="belt" size={34} /></span> : undefined };
    }
  }
  if (b.beat === 'turn') {
    switch (b.id) {
      case 'kickout': case 'escape': return { figs: [{ ids: who, at: 'left dim' }, { ids: on, at: 'right big' }], prop: word('2.9') };
      case 'nearfall': return { figs: [{ ids: on, at: 'right down' }, { ids: who, at: 'left big' }], prop: word('2') };
      case 'runin': return { figs: [{ ids: on, at: 'left falling' }, { ids: who, at: 'right big' }], burst: true };
      case 'dive': return { figs: [{ ids: on, at: 'right low dim' }, { ids: who, at: 'left flying big' }] };
      case 'weapon': return { figs: [{ ids: on, at: 'right falling' }, { ids: who, at: 'left lunge' }], burst: true };
      case 'comeback': return { figs: [{ ids: on, at: 'right backing' }, { ids: who, at: 'left lunge big' }], burst: true };
      default: return { figs: [{ ids: on, at: 'right down' }, { ids: who, at: 'left big' }] };
    }
  }
  if (b.beat === 'after') {
    switch (b.id) {
      case 'sneak': return { figs: [{ ids: who, at: 'right behind' }, { ids: on, at: 'left falling' }], burst: true };
      case 'weapon': return { figs: [{ ids: on, at: 'right falling' }, { ids: who, at: 'left lunge big' }], burst: true };
      case 'brawl': return { figs: [{ ids: who, at: 'left lunge' }, { ids: on, at: 'right lunge' }], burst: true };
      case 'save': return { figs: [{ ids: on, at: 'mid down' }, { ids: who, at: 'left backing' }, { ids: b.save ?? [], at: 'right big' }] };
      case 'betray': return b.save?.length
        ? { figs: [{ ids: on, at: 'mid down' }, { ids: who, at: 'left backing' }, { ids: b.save, at: 'right big' }] }
        : { figs: [{ ids: who, at: 'left big' }, { ids: on, at: 'right falling' }], burst: true };
      default: return { figs: [{ ids: on, at: 'right down' }, { ids: who, at: 'left big' }] };
    }
  }
  switch (b.id) {
    case 'draw': case 'none': return { figs: [{ ids: who, at: 'left down' }, { ids: on, at: 'right down' }] };
    case 'dq': case 'countout': return { figs: [{ ids: who, at: 'left dim' }, { ids: on, at: 'right leaving' }] };
    case 'climb': return { figs: [{ ids: on, at: 'right low dim' }, { ids: who, at: 'mid flying big' }] };
    case 'escape': return { figs: [{ ids: on, at: 'left dim' }, { ids: who, at: 'right leaving' }] };
    case 'rollup': return { figs: [{ ids: on, at: 'right down' }, { ids: who, at: 'left lunge' }], prop: word('3!') };
    default: return { figs: [{ ids: on, at: 'right down' }, { ids: who, at: 'left big' }], prop: word('3') };
  }
}

export function MatchArt({ world, b, belt }: { world: World; b: MatchBeat; belt: boolean }) {
  return <Stage world={world} s={matchScene(b, belt)} place={`beat-${b.beat} is-${b.id}`} />;
}

/** The drawing for one beat: portraits staged like a comic panel. */
export function BeatArt({ world, seg, beat }: { world: World; seg: TalkSegment; beat: BeatKey }) {
  const b = seg.beats!;
  return <Stage world={world} s={scene(beat, b, seg)} place={`beat-${beat} ${beat === 'open' ? `at-${b.open}` : `is-${b[beat]}`}`} />;
}

function Stage({ world, s, place }: { world: World; s: ReturnType<typeof scene>; place: string }) {
  return (
    <span className={`beat-art ${place}`} aria-hidden="true">
      {s.burst && <svg className="beat-burst" viewBox="0 0 100 100"><path d="M50 2l8 22 20-14-6 24 26 0-20 16 20 18-25-2 6 25-20-15-9 22-9-22-20 15 6-25-25 2 20-18-20-16 26 0-6-24 20 14z" /></svg>}
      {s.figs.map((f, i) => {
        const ws = f.ids.map((id) => world.wrestlers[id]).filter(Boolean);
        return (
          <span key={i} className={`beat-fig ${f.at}`}>
            {ws.length ? ws.slice(0, 3).map((w) => <Avatar key={w.id} w={w} size={72} shape="portrait" />) : <span className="beat-nobody">?</span>}
          </span>
        );
      })}
      {s.prop}
    </span>
  );
}
