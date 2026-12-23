import { useState } from 'react';
import type { GameCtx } from './App';
import { Bar } from './components';
import {
  HOW_IT_ENDS, HOW_ORDER, MOVES, MOVE_KIND_LABEL, MOVE_ORDER, NEW_FINISHER_KEEP, beliefLabel, changeFinisher, changeSignature, endsInAFall, fallOf, findFeud, howEffect, moveFit, movesOf, worksFor,
  type HowItEnds, type MatchSegment, type MoveKind, type ScheduledEvent, type World, type Wrestler,
} from '../engine';

const KINDS = Object.keys(MOVE_KIND_LABEL) as MoveKind[];
const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`;

/** The list of moves, by kind, with how well each one suits the wrestler. */
export function MoveSelect({ w, value, onChange }: { w: Wrestler; value: string; onChange: (k: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {KINDS.map((k) => (
        <optgroup key={k} label={MOVE_KIND_LABEL[k]}>
          {MOVE_ORDER.filter((m) => MOVES[m].kind === k).map((m) => <option key={m} value={m}>{`${MOVES[m].label} (fit ${moveFit(w, m)})`}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

/** How the fall happens, with what each way does to the match and to the people in it. */
export function HowField({ world, ev, seg, isMain, onChange }: { world: World; ev: ScheduledEvent; seg: MatchSegment; isMain: boolean; onChange: (how: HowItEnds | undefined) => void }) {
  const fall = fallOf(world, seg);
  if (!endsInAFall(seg) || seg.finish === 'squash' || !fall) return null;
  const now = seg.how ?? 'finisher';
  const { by, on } = fall;
  const feudId = seg.feudId ?? findFeud(world, seg.sides[0], seg.sides.slice(1).flat())?.id;
  const fx = (how: HowItEnds) => howEffect(world, ev, { ...seg, how, feudId }, isMain);
  const e = fx(now);
  const mine = movesOf(world, by);
  const theirs = movesOf(world, on);
  const after = Math.round(Math.max(5, Math.min(100, mine.belief + e.belief)));
  const was = Math.round(mine.belief);
  return (
    <div className="ss-aims" role="radiogroup" aria-label="How it ends">
      <span className="ss-field-label">How it ends</span>
      <div className="ss-aim-list ss-how-list">
        {HOW_ORDER.map((h) => {
          const x = fx(h);
          return (
            <button key={h} type="button" role="radio" aria-checked={now === h} className={`ss-aim ${now === h ? 'on' : ''}`} onClick={() => onChange(h === 'finisher' ? undefined : h)}>
              <span className="ss-aim-name">{HOW_IT_ENDS[h].label}</span>
              {!seg.randomWinner && <span className={`ss-aim-fx ${x.bonus >= 0.5 ? 'pos' : x.bonus <= -0.5 ? 'neg' : 'muted'}`}>{signed(x.bonus)}</span>}
            </button>
          );
        })}
      </div>
      <p className="small muted ss-aim-blurb">{HOW_IT_ENDS[now].blurb}</p>
      {seg.randomWinner ? <p className="small muted ss-aim-blurb">The winner is drawn during the show, so what it adds depends on who wins.</p> : (
        <ul className="how-facts small">
          {now === 'stolen'
            ? <li>{`${by.name} wins with ${theirs.finisher.name}, the finisher of ${on.name}`}</li>
            : now === 'rollup' ? <li>{`${by.name} rolls up ${on.name}`}</li>
              : <li>{`${by.name} beats ${on.name} with ${mine.finisher.name}`}</li>}
          {(now === 'finisher' || now === 'kickout') && <li className={after < was ? 'neg' : after > was ? 'pos' : 'muted'}>{after === was ? `Belief in the finisher stays at ${was}` : `Belief in the finisher ${was} to ${after}`}</li>}
          {e.heat > 0 && <li className="pos">{`Feud heat +${e.heat}`}</li>}
          {e.winShare < 1 && <li className="neg">The winner gains less</li>}
          {e.lossShare < 1 && <li className="pos">The loss hurts less</li>}
          {e.lossShare > 1 && <li className="neg">The loss hurts more</li>}
        </ul>
      )}
    </div>
  );
}

/** Finisher and signature on the profile; your own wrestlers can change them. */
export function MovesPanel({ world, w, refresh }: Pick<GameCtx, 'world' | 'refresh'> & { w: Wrestler }) {
  const m = movesOf(world, w);
  const mine = worksFor(w, world.playerPromotionId) && !w.retired;
  const [edit, setEdit] = useState<'finisher' | 'signature' | undefined>();
  const [name, setName] = useState('');
  const [move, setMove] = useState('');
  const [msg, setMsg] = useState('');
  const open = (k: 'finisher' | 'signature') => { setEdit(edit === k ? undefined : k); setName(m[k].name); setMove(m[k].move); setMsg(''); };
  const save = () => {
    const problem = (edit === 'finisher' ? changeFinisher : changeSignature)(world, w, name, move);
    setMsg(problem);
    if (!problem) { setEdit(undefined); refresh(); }
  };
  const swapping = edit === 'finisher' && move !== m.finisher.move;
  return (
    <section className="panel moves-panel">
      <div className="panel-head"><h3>Moves</h3></div>
      <div className="move-row">
        <span className="small muted">Finisher</span>
        <strong className="move-name" data-no-i18n>{m.finisher.name}</strong>
        <span className="small muted">{MOVES[m.finisher.move]?.label}</span>
        {mine && <button className="linkish small" aria-expanded={edit === 'finisher'} onClick={() => open('finisher')}>Change</button>}
      </div>
      <div className="move-belief">
        <span className="small">{beliefLabel(m.belief)}</span><span className="small muted">{Math.round(m.belief)}</span>
      </div>
      <Bar value={m.belief} />
      <p className="small muted">{m.wins || m.kickouts
        ? `Ended ${m.wins} ${m.wins === 1 ? 'match' : 'matches'}. ${m.kickouts === 0 ? 'Nobody has kicked out of it.' : m.kickouts === 1 ? 'Kicked out of once.' : `Kicked out of ${m.kickouts} times.`}`
        : 'The more matches it ends, the more the crowd believes in it. Kick-outs use that up.'}</p>
      <div className="move-row">
        <span className="small muted">Signature</span>
        <strong className="move-name" data-no-i18n>{m.signature.name}</strong>
        <span className="small muted">{MOVES[m.signature.move]?.label}</span>
        {mine && <button className="linkish small" aria-expanded={edit === 'signature'} onClick={() => open('signature')}>Change</button>}
      </div>
      {edit && (
        <div className="gimmick-change">
          <label className="small">{edit === 'finisher' ? 'Name of the finisher' : 'Name of the signature'}
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="small">Move<MoveSelect w={w} value={move} onChange={setMove} /></label>
          <button className="pill primary" disabled={!name.trim()} onClick={save}>Save</button>
          <button className="pill ghost" onClick={() => setEdit(undefined)}>Cancel</button>
          <p className="small muted">{edit === 'signature' ? 'The signature is the move that gets the near falls.'
            : swapping ? `A different move starts over: belief goes from ${Math.round(m.belief)} to ${Math.round(m.belief * NEW_FINISHER_KEEP)}.`
              : 'A new name keeps what the crowd believes. A different move doesn\'t.'}</p>
          {msg && <p className="small neg">{msg}</p>}
        </div>
      )}
    </section>
  );
}
