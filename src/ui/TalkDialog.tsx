import { Linked } from './links';
import { useEffect, useRef, useState } from 'react';
import { type Alert, type TalkAction, type TalkResult, type Wrestler, type World, moraleLabel, talkAction, talkOptions } from '../engine';
import { Avatar, Icon } from './art';
import { worksFor } from '../engine';

export interface TalkAbout {
  kind: string;
  source?: string;
  text?: string;
}

/** A one-to-one talk with a wrestler. What you can bring up depends on what is bothering them. */
export function TalkDialog({ world, w, about, onClose, onDone }: { world: World; w: Wrestler; about?: TalkAbout; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [log, setLog] = useState<TalkResult[]>([]);

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const say = (id: TalkAction) => {
    const r = talkAction(world, w, id, about?.kind);
    setLog((l) => [...l, r]);
    onDone();
  };
  const options = talkOptions(world, w);
  const topical = options.filter((o) => o.topical);
  const general = options.filter((o) => !o.topical);
  const optionButton = (o: (typeof options)[number]) => (
    <button key={o.id} className={`talk-option${o.topical ? ' topical' : ''}`} disabled={Boolean(o.disabled)} onClick={() => say(o.id)}>
      <strong>{o.label}</strong>
      <span className="small muted">{o.disabled ?? o.hint}</span>
    </button>
  );

  return (
    <dialog ref={ref} className="seg-dialog nego talk-dialog" aria-labelledby="talk-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="nego-head">
        <Avatar w={w} size={64} />
        <div>
          <h2 id="talk-title">Talk to {w.name}</h2>
          <p className="small muted">{moraleLabel(w.morale)} ({Math.round(w.morale)}) · {w.alignment}</p>
        </div>
      </div>

      {about?.text && (
        <blockquote className="talk-report">
          <span className="talk-report-src"><Icon name="mic" size={14} /> {about.source}</span>
          <Linked text={about.text} />
        </blockquote>
      )}

      <ul className="talk-log" aria-live="polite">
        {log.length === 0 && <li className="muted small">What do you want to tell them?</li>}
        {log.map((l, i) => (
          <li key={i} className="talk-turn">
            <p className="talk-you">{l.you}</p>
            <p className={`talk-them ${l.reaction}`}><Avatar w={w} size={28} /> <span>"{l.them}"</span></p>
            <p className="talk-fx small">{l.effects.join(' · ')}</p>
          </li>
        ))}
      </ul>

      <div className="talk-options">
        {topical.length > 0 && <h3 className="small muted">About what's bothering them</h3>}
        {topical.map(optionButton)}
        <h3 className="small muted">{topical.length ? 'Anything else' : 'Say something'}</h3>
        {general.map(optionButton)}
      </div>

      <div className="nego-actions">
        <button className="pill ghost" onClick={onClose}>{log.length ? 'Done' : 'Never mind'}</button>
      </div>
    </dialog>
  );
}

/** Pop-up notifications (dirt-sheet reports). Shows the newest three. */
export function AlertStack({ world, alerts, onTalk, onDismiss, onDismissAll }: {
  world: World; alerts: Alert[]; onTalk: (a: Alert) => void; onDismiss: (a: Alert) => void; onDismissAll: () => void;
}) {
  if (!alerts.length) return null;
  const shown = alerts.slice(-3).reverse();
  const me = world.playerPromotionId;
  return (
    <section className="alert-stack" aria-label="Notifications" aria-live="polite">
      {shown.map((a) => {
        const ws = a.wrestlerIds.map((id) => world.wrestlers[id]).filter((w) => w && worksFor(w, me));
        return (
          <article key={a.id} className="alert-card">
            <header><span className="post-pic insider" aria-hidden="true"><Icon name="mic" size={16} /></span><strong>{a.source}</strong><span className="post-badge insider">Report</span></header>
            <p><Linked text={a.text} /></p>
            <div className="row">
              {ws.map((w) => <button key={w.id} className="pill primary small-pill" onClick={() => onTalk({ ...a, wrestlerIds: [w.id] })}>Talk to {w.name}</button>)}
              <button className="pill ghost small-pill" onClick={() => onDismiss(a)}>Dismiss</button>
            </div>
          </article>
        );
      })}
      {alerts.length > 3 && <button className="pill ghost small-pill alert-more" onClick={onDismissAll}>Dismiss all {alerts.length}</button>}
    </section>
  );
}
