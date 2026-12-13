import { Linked } from './links';
import { useEffect, useRef } from 'react';
import { type World, formatDate, sizeLabel } from '../engine';

/** Fired: the run is over. The save stays readable. */
export function GameOver({ world, onMenu, onStay }: { world: World; onMenu: () => void; onStay: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const me = world.promotions[world.playerPromotionId];
  const shows = Object.values(world.events).filter((e) => e.promotionId === me.id && e.result);
  const met = world.board?.objectives.filter((o) => o.status === 'met').length ?? 0;
  const awards = (world.awards ?? []).flatMap((y) => y.awards).filter((a) => a.promotionId === me.id).length;
  const days = world.gameOver!.day;
  return (
    <dialog ref={ref} className="seg-dialog nego game-over" aria-labelledby="go-title" onCancel={(e) => { e.preventDefault(); onStay(); ref.current?.close(); }}>
      <h2 id="go-title">You've been fired</h2>
      <p><Linked text={world.gameOver!.reason} /></p>
      <dl className="facts">
        <div><dt>Tenure</dt><dd>{Math.round(days / 7)} weeks</dd></div>
        <div><dt>Shows run</dt><dd>{shows.length}</dd></div>
        <div><dt>Objectives met</dt><dd>{met}</dd></div>
        <div><dt>Awards</dt><dd>{awards}</dd></div>
      </dl>
      <p className="small muted">You left {me.name} as a {sizeLabel(me.size).toLowerCase()} promotion on {formatDate(world.startDate, days, false)}.</p>
      <div className="nego-actions">
        <button className="pill ghost" onClick={() => { ref.current?.close(); onStay(); }}>Look around</button>
        <span className="spacer" />
        <button className="pill primary" onClick={onMenu}>Main menu</button>
      </div>
    </dialog>
  );
}
