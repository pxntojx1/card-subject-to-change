import { TLink } from './links';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { GameCtx } from './App';
import { Avatar, Icon } from './art';
import { Bar, Panel, Score } from './components';
import { useSticky } from './sticky';
import { SideTeam, TeamPicks } from './TeamPicks';
import { CARD_LABEL, FilterBar, NO_FILTER, feuding, matchesFilter } from './WrestlerFilter';
import {
  type Feud, type World, type Wrestler, activeFeuds, blowoffOutlook, bookBlowoff, bookedBlowoff, endFeud, recentBlowoff, findFeud, formatDate, inRingRating, outLabel, popularityIn, promoRating,
  promotionTitles, startFeud,
} from '../engine';
import { worksFor } from '../engine';

const SIZES: [number, string][] = [[1, 'One on one'], [2, 'Two on two'], [3, 'Three on three']];
const sideClass = (i: number) => `p${i + 1}`;

/** Start a feud the way you book a match: two sides, a versus stage, and the roster to pick from. */
export function FeudDialog({ world, onClose, onCreated }: { world: World; onClose: () => void; onCreated: (f: Feud) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const me = world.promotions[world.playerPromotionId];
  const [size, setSize] = useState(1);
  const [sides, setSides] = useState<string[][]>([[], []]);
  const [side, setSide] = useState(0);
  const [titleId, setTitleId] = useState('');
  const [filter, setFilter] = useSticky('feud.filter', NO_FILTER);
  const [peek, setPeek] = useState<string | null>(null);
  const titles = promotionTitles(world, me.id);

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const inFeud = useMemo(() => feuding(world), [world]);
  const sideOf = (wid: string) => sides.findIndex((g) => g.includes(wid));
  const hurt = (w: Wrestler) => (w.injuredUntil ?? -1) > world.day;
  const roster = Object.values(world.wrestlers)
    .filter((w) => worksFor(w, me.id) && !w.retired)
    .filter((w) => sideOf(w.id) >= 0 || matchesFilter(world, w, filter, inFeud))
    .sort((a, b) => popularityIn(b, me.homeRegion) - popularityIn(a, me.homeRegion));
  const champOf = (wid: string) => titles.find((t) => t.holderIds.includes(wid));

  const add = (wid: string) => {
    const next = sides.map((x) => x.filter((y) => y !== wid));
    if (next[side].length >= size) next[side] = next[side].slice(1);
    next[side] = [...next[side], wid];
    setSides(next);
    if (next[side].length >= size) { const o = next.findIndex((x, i) => i !== side && x.length < size); if (o >= 0) setSide(o); }
  };
  const remove = (wid: string) => setSides((cur) => cur.map((x) => x.filter((y) => y !== wid)));
  const resize = (n: number) => { setSize(n); setSides((cur) => cur.map((x) => x.slice(0, n))); setSide(0); };

  const ready = sides.every((s) => s.length > 0);
  const existing = ready ? findFeud(world, sides[0], sides[1]) : undefined;
  const title = titleId ? world.titles[titleId] : undefined;
  const shown = peek ? world.wrestlers[peek] : undefined;
  const create = () => { const f = startFeud(world, me.id, sides[0], sides[1], titleId || undefined); onCreated(f); };

  return (
    <dialog ref={ref} className="seg-dialog select-screen" aria-labelledby="feud-dialog-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="ss-top">
        <h2 id="feud-dialog-title">New feud</h2>
        <select aria-label="Feud size" value={size} onChange={(e) => resize(Number(e.target.value))}>
          {SIZES.map(([n, label]) => <option key={n} value={n}>{label}</option>)}
        </select>
        <span className="spacer" />
        <button className="rail-btn ss-close" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
      </div>

      <div className="ss-stage">
        {sides.map((members, si) => (
          <Fragment key={si}>
            {si > 0 && <span className="ss-vs" aria-hidden="true">VS</span>}
            <button className={`ss-side ${sideClass(si)} ${side === si ? 'picking' : ''}`} onClick={() => setSide(si)}
              aria-pressed={side === si} aria-label={`Side ${si + 1}${side === si ? ', picking' : ''}`}>
              <span className="ss-portraits">
                {members.map((wid) => world.wrestlers[wid]).filter(Boolean).map((w) => (
                  <span key={w.id} className="ss-fighter">
                    <Avatar w={w} size={size > 2 ? 76 : 104} shape="portrait" belt={!!champOf(w.id)} />
                    <span className="ss-banner">{w.name}</span>
                  </span>
                ))}
                {Array.from({ length: Math.max(0, size - members.length) }, (_, k) => (
                  <span key={`e${k}`} className="ss-fighter empty"><span className="ss-unknown" style={{ width: size > 2 ? 76 : 104, height: (size > 2 ? 76 : 104) * 1.25 }}>?</span>
                    <span className="ss-banner">{side === si ? 'Choose' : 'Open'}</span></span>
                ))}
              </span>
              {members.length >= 2 && <SideTeam world={world} ids={members} />}
            </button>
          </Fragment>
        ))}
      </div>

      <div className="ss-info" aria-live="polite">
        {shown ? (
          <>
            <Avatar w={shown} size={36} />
            <strong>{shown.name}</strong>
            <span className={`small side-${shown.alignment}`}>{shown.alignment}</span>
            <span className="small muted">{CARD_LABEL[shown.cardPosition]}</span>
            {inFeud.has(shown.id) && <span className="small gold">Already in a feud</span>}
            <span className="ss-info-stats">
              <span className="small muted">Ring</span><Score value={inRingRating(shown.attrs)} />
              <span className="small muted">Mic</span><Score value={promoRating(shown.attrs)} />
              <span className="small muted">Pop</span><Score value={popularityIn(shown, me.homeRegion)} />
            </span>
            {champOf(shown.id) && <span className="small gold">{champOf(shown.id)!.name}</span>}
          </>
        ) : (
          <span className="small muted">Picking for the highlighted side. Faces against heels draw the most heat. Click to pick, click again to drop them.</span>
        )}
      </div>
      <FilterBar value={filter} onChange={setFilter} compact />
      {size >= 2 && (
        <TeamPicks world={world} perSide={size} groups={sides} blocked={() => false}
          onPick={(ids) => setSides((cur) => {
            const next = cur.map((x) => x.filter((y) => !ids.includes(y)));
            next[side] = ids.slice(0, size);
            const o = next.findIndex((x, i) => i !== side && x.length < size);
            if (o >= 0) setSide(o);
            return next;
          })} />
      )}

      <div className="ss-grid" onPointerLeave={() => setPeek(null)}>
        {roster.map((w) => {
          const s = sideOf(w.id);
          const out = hurt(w);
          return (
            <button key={w.id} className={`ss-tile ${s >= 0 ? `picked ${sideClass(s)}` : ''}`}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPeek(w.id); }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setPeek(w.id); }}
              onClick={() => (s >= 0 ? remove(w.id) : add(w.id))} aria-pressed={s >= 0}
              aria-label={`${w.name}${inFeud.has(w.id) ? ', in a feud' : ''}${out ? `, ${outLabel(w).toLowerCase()}` : ''}`}>
              <Avatar w={w} size={84} shape="portrait" />
              <span className="ss-tile-name">{w.name}</span>
              {champOf(w.id) && <span className="ss-belt" title={champOf(w.id)!.name}>★</span>}
              {out ? <span className="ss-out">{outLabel(w)}</span> : inFeud.has(w.id) && s < 0 && <span className="ss-out soft">In a feud</span>}
            </button>
          );
        })}
        {roster.length === 0 && <p className="small muted ss-empty">No one on your roster matches these filters.</p>}
      </div>

      <div className="ss-bottom">
        <label>Over
          <select value={titleId} onChange={(e) => setTitleId(e.target.value)}>
            <option value="">Nothing (personal)</option>{titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        {existing && <span className="small warn">These two are already feuding (heat {Math.round(existing.heat)}).</span>}
        {!existing && ready && recentBlowoff(world, sides[0], sides[1]) && <span className="small warn">Their last feud ended in a blowoff recently. Fans won't care much yet: it starts cold.</span>}
        {title && ready && !sides.flat().some((id) => title.holderIds.includes(id)) && title.holderIds.length > 0 && (
          <span className="small muted">The champion isn't in this feud: it will be about who gets the shot.</span>
        )}
        <span className="spacer" />
        <button className="pill ghost" onClick={onClose}>Cancel</button>
        <button className="pill primary" disabled={!ready || !!existing} title={!ready ? 'Pick someone for both sides' : ''} onClick={create}>Start feud</button>
      </div>
    </dialog>
  );
}

/** Active storylines with their heat, and the button to start a new one. */
export function StorylinesPanel({ world, refresh, go }: Pick<GameCtx, 'world' | 'refresh' | 'go'>) {
  const [open, setOpen] = useState(false);
  const feuds = activeFeuds(world, world.playerPromotionId);
  const name = (id: string) => world.wrestlers[id]?.name ?? '?';
  const link = (ids: string[]) => ids.map((id, i) => (
    <span key={id}>{i ? ' & ' : ''}<button className="linkish" onClick={() => go({ name: 'wrestler', id })}>{name(id)}</button></span>
  ));
  return (
    <Panel title="Active feuds" actions={<button className="pill small-pill" onClick={() => setOpen(true)}>Add feud</button>}>
      {feuds.length === 0 && <p className="small muted">No active feuds. Feuds build heat with promos and matches, and pay off on specials.</p>}
      <ul className="feud-list">
        {feuds.map((f) => (
          <li key={f.id} className="feud-row">
            <span className="feud-faces">
              {f.sideA.slice(0, 2).map((id) => world.wrestlers[id] && <Avatar key={id} w={world.wrestlers[id]} size={34} />)}
              <span className="feud-vs">vs</span>
              {f.sideB.slice(0, 2).map((id) => world.wrestlers[id] && <Avatar key={id} w={world.wrestlers[id]} size={34} />)}
            </span>
            <span className="feud-text">
              <span>{link(f.sideA)} <span className="muted">vs</span> {link(f.sideB)}</span>
              <span className="small muted">{f.titleId && world.titles[f.titleId] ? <span className="gold"><TLink id={f.titleId} />, </span> : null}since {formatDate(world.startDate, f.startDay, false)}</span>
            </span>
            <span className="feud-heat" title="A feud only loses heat when a show leaves it out: 10%, once a week at most. Days without a show cost nothing."><Bar value={f.heat} /><span className="small">heat {Math.round(f.heat)}</span></span>
            <span className="feud-actions">
              {(() => {
                const b = bookedBlowoff(world, f);
                return b
                  ? <button className="linkish feud-blowoff" title={blowoffOutlook(f.heat)} onClick={() => go({ name: 'booking', id: b.event.id })}>Blowoff at {b.event.name}, {formatDate(world.startDate, b.event.day, false)}</button>
                  : <button className="pill small-pill" title={blowoffOutlook(f.heat)} onClick={() => { const m = bookBlowoff(world, f); refresh(); if (m) go({ name: 'booking', id: m.event.id }); }}>Book blowoff</button>;
              })()}
              <button className="pill ghost small-pill" onClick={() => { endFeud(world, f.id); refresh(); }}>End</button>
            </span>
          </li>
        ))}
      </ul>
      {open && <FeudDialog world={world} onClose={() => setOpen(false)} onCreated={() => { setOpen(false); refresh(); }} />}
    </Panel>
  );
}
