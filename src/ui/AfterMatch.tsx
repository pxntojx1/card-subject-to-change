import { Avatar, Icon } from './art';
import {
  ATTACKS, ATTACK_ORDER, attackOutlook, attackSides, findFeud, isInjured, nightOf, sideName, worksFor,
  type AttackKind, type MatchSegment, type PostMatchAttack, type ScheduledEvent, type World, type Wrestler,
} from '../engine';

const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`;

/** An attack once the bell has rung: what kind, by whom, on whom, and whether anybody stops it. */
export function AfterMatchField({ world, ev, seg, rating, onChange }: {
  world: World; ev: ScheduledEvent; seg: MatchSegment; rating: number; onChange: (x: PostMatchAttack | undefined) => void;
}) {
  if (seg.sides.length < 2 || seg.sides.some((s) => !s.length)) return null;
  const x = seg.after;
  const { loser, winner } = attackSides(world, seg);
  const open = Boolean(seg.randomWinner);
  const decided = seg.winner !== null;
  const inMatch = seg.sides.flat();
  const see = (after: PostMatchAttack) => attackOutlook(world, ev, { ...seg, after }, rating);
  const now = x && see(x);
  const set = (patch: Partial<PostMatchAttack>) => onChange({ ...x!, ...patch });
  const choose = (kind: AttackKind | undefined) => {
    if (!kind) return onChange(undefined);
    // Somebody bitter enough to do it: the loser, unless the winner is the only heel there.
    const heel = (ids: string[]) => ids.some((id) => world.wrestlers[id]?.alignment === 'heel');
    onChange(x ? { ...x, kind, ...(kind === 'brawl' ? { save: undefined } : {}) } : { kind, from: heel(winner) && !heel(loser) ? 'winner' : 'loser' });
  };
  const people = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, ev.promotionId) && !w.retired && !inMatch.includes(w.id) && !isInjured(w, nightOf(ev)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const here = inMatch.map((id) => world.wrestlers[id]).filter(Boolean);
  const cast = now?.cast;
  const feud = cast && findFeud(world, cast.by, cast.on);
  const by = x?.by ?? [], on = x?.on ?? [], save = x?.save ?? [];

  return (
    <div className="ss-aims" role="group" aria-label="After the match">
      <span className="ss-field-label">After the match</span>
      <div className="ss-aim-list" role="radiogroup" aria-label="Attack after the match">
        <button type="button" role="radio" aria-checked={!x} className={`ss-aim ${!x ? 'on' : ''}`} onClick={() => choose(undefined)}>
          <span className="ss-aim-name">Nothing</span>
        </button>
        {ATTACK_ORDER.map((k) => {
          const fx = see({ ...(x ?? { from: 'loser' }), kind: k });
          return (
            <button key={k} type="button" role="radio" aria-checked={x?.kind === k} className={`ss-aim ${x?.kind === k ? 'on' : ''}`} onClick={() => choose(k)}>
              <span className="ss-aim-name">{ATTACKS[k].label}</span>
              {x && fx && <span className={`ss-aim-fx ${fx.bonus >= 0.5 ? 'pos' : fx.bonus <= -0.5 ? 'neg' : 'muted'}`}>{signed(fx.bonus)}</span>}
            </button>
          );
        })}
      </div>
      <p className="small muted ss-aim-blurb">{x ? ATTACKS[x.kind].blurb : 'The match ends and everybody goes home. An attack here heats up a feud, or starts one.'}</p>
      {x && (
        <div className="ss-options ss-more after-who">
          <label>{x.kind === 'brawl' ? 'Who fights' : 'Who attacks'}
            <select value={x.kind === 'brawl' && x.from === 'winner' ? 'loser' : x.from} onChange={(e) => {
              const from = e.target.value as PostMatchAttack['from'];
              set(from === 'pick' ? { from, by: [], on: decided && !open ? [...winner] : [...seg.sides[0]] } : { from, by: undefined, on: undefined });
            }}>
              {x.kind === 'brawl'
                ? <option value="loser">Both sides of the match</option>
                : <>
                  <option value="loser">{open ? 'Whoever loses' : decided ? `The loser (${sideName(world, loser)})` : sideName(world, loser)}</option>
                  <option value="winner">{open ? 'Whoever wins' : decided ? `The winner (${sideName(world, winner)})` : sideName(world, winner)}</option>
                </>}
              <option value="pick">Somebody else</option>
            </select>
          </label>
          {x.from === 'pick' && <>
            <Names world={world} ids={by} label="Attackers" empty="Pick who attacks…" more="Add another…"
              pool={[...people, ...here].filter((w) => !by.includes(w.id) && !save.includes(w.id))} onChange={(ids) => set({ by: ids, on: on.filter((id) => !ids.includes(id)) })} />
            <label>Against
              <select value={on.join()} onChange={(e) => set({ on: e.target.value.split(',').filter(Boolean) })}>
                {!on.length && <option value="">Pick somebody…</option>}
                {seg.sides.map((s, i) => (s.length > 1 ? <option key={i} value={s.join()} disabled={s.some((id) => by.includes(id))}>{sideName(world, s)}</option> : null))}
                {here.filter((w) => !by.includes(w.id)).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </label>
          </>}
          {x.kind !== 'brawl' && (
            <Names world={world} ids={save} label="Who makes the save" empty="Nobody" more="Add another…"
              pool={[...people, ...here].filter((w) => !save.includes(w.id) && !(cast?.by ?? by).includes(w.id) && !(cast?.on ?? on).includes(w.id))} onChange={(ids) => set({ save: ids.length ? ids : undefined })} />
          )}
        </div>
      )}
      {x && !now && <p className="small warn ss-aim-blurb">Pick who attacks and who takes it.</p>}
      {x && now && (
        <ul className="how-facts small">
          {(!open || x.from === 'pick') && <li>{x.kind === 'brawl'
            ? `${sideName(world, now.cast.by)} and ${sideName(world, now.cast.on)} keep fighting`
            : `${sideName(world, now.cast.by)} ${now.cast.by.length > 1 ? 'attack' : 'attacks'} ${sideName(world, now.cast.on)}`}</li>}
          <li className="pos">{feud ? `Feud heat about +${Math.round(now.heat)}` : `Starts a feud, with heat about +${Math.round(now.heat)}`}</li>
          <li className={now.risk >= 0.12 ? 'neg' : 'muted'}>{`Chance somebody gets hurt: ${Math.round(now.risk * 100)}%`}</li>
          {!seg.dark && <li className="muted">{`Takes ${now.minutes} more minutes of the show`}</li>}
          {!open && now.why.map((w) => <li key={w.text} className={w.good ? 'pos' : 'neg'}>{w.text}</li>)}
          {open && x.from !== 'pick' && <li className="muted">The winner is drawn during the show, so who attacks whom depends on that.</li>}
          {now.cast.betrayal && !open && !seg.turn && <li className="muted">This ends whatever they had. A turn goes well with it.</li>}
        </ul>
      )}
    </div>
  );
}

/** A short list of people with a way to add and take out. */
function Names({ world, ids, label, empty, more, pool, onChange }: {
  world: World; ids: string[]; label: string; empty: string; more: string; pool: Wrestler[]; onChange: (ids: string[]) => void;
}) {
  return (
    <div className="after-names" role="group" aria-label={label}>
      <label>{label}
        <select value="" onChange={(e) => e.target.value && onChange([...ids, e.target.value])}>
          <option value="">{ids.length ? more : empty}</option>
          {pool.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </label>
      {ids.map((id) => world.wrestlers[id]).filter(Boolean).map((w) => (
        <span key={w.id} className="after-name">
          <Avatar w={w} size={26} />{w.name}
          <button type="button" aria-label={`Remove ${w.name}`} onClick={() => onChange(ids.filter((id) => id !== w.id))}><Icon name="close" size={14} /></button>
        </span>
      ))}
    </div>
  );
}
