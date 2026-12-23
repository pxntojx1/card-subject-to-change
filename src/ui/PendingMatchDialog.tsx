import { useEffect, useRef } from 'react';
import { type PendingMatch, type World, PENDING_GRACE, bookPending, declinePending, formatDate, pendingTarget, postponePending } from '../engine';
import { Avatar } from './art';
import { Linked } from './links';

const names = (world: World, ids: string[]) => ids.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ');

/**
 * A challenge or contract signing set up a match: the player picks where it
 * happens, or puts it off (and gets a reminder the fans are waiting).
 */
export function PendingMatchDialog({ world, p, onDone }: { world: World; p: PendingMatch; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);
  const show = pendingTarget(world, p, 'show');
  const special = pendingTarget(world, p, 'special');
  const when = (day: number) => formatDate(world.startDate, day, false);
  const act = (fn: () => void) => { fn(); onDone(); };
  return (
    <dialog ref={ref} className="seg-dialog pending-dialog" aria-labelledby="pm-title" onCancel={(e) => e.preventDefault()}>
      <h2 id="pm-title">{p.answer ? 'Somebody answered' : 'Match made'}</h2>
      <div className="pending-faces">
        {p.sides.map((s, i) => (
          <div key={i} className="pending-side">
            {s.slice(0, 1).map((id) => world.wrestlers[id] && <Avatar key={id} w={world.wrestlers[id]} size={88} shape="portrait" />)}
            <strong>{names(world, s)}</strong>
          </div>
        ))}
      </div>
      {p.answer ? (
        <p className="muted"><span><Linked text={`${names(world, p.sides[0])} issued an open challenge. ${names(world, p.sides[1])} wants the match.`} /></span> <span>Nothing is promised yet. Where does it happen?</span></p>
      ) : <p className="muted"><span>{p.big ? 'They signed the contract.' : 'The challenge was accepted.'}</span> <span>The fans expect to see it. Where does it happen?</span></p>}
      <div className="pending-actions">
        <button className="pill primary" disabled={!show} onClick={() => act(() => bookPending(world, p.id, 'show'))}>
          {show ? <><span>Book on the next show</span><span className="small">{show.name}, {when(show.day)}</span></> : <span>No show scheduled</span>}
        </button>
        <button className="pill" disabled={!special} onClick={() => act(() => bookPending(world, p.id, 'special'))}>
          {special ? <><span>Book on a special</span><span className="small">{special.name}, {when(special.day)}</span></> : <span>No special scheduled</span>}
        </button>
        {p.answer
          ? <button className="pill ghost" onClick={() => act(() => declinePending(world, p.id))}>Let it go</button>
          : <button className="pill ghost" onClick={() => act(() => postponePending(world, p.id))}>Postpone</button>}
      </div>
      <p className="small muted">{p.answer ? 'Nothing is promised until you say yes. Letting it go costs you nothing.' : `If you postpone it, you have ${PENDING_GRACE / 7} weeks to put it on a card yourself. Miss that and your promotion loses the fans' trust.`}</p>
    </dialog>
  );
}
