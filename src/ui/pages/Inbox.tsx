import { useState } from 'react';
import type { GameCtx } from '../App';
import { acceptTvOffer, declineTvOffer, formatDate } from '../../engine';

export function InboxPage({ world, refresh, go }: GameCtx) {
  const [open, setOpen] = useState<string | null>(world.inbox[0]?.id ?? null);
  const msg = world.inbox.find((m) => m.id === open);
  const offer = msg?.ref?.type === 'tv_offer' ? world.tvOffers[msg.ref.id] : undefined;

  return (
    <div className="inbox">
      <ul className="inbox-list">
        {world.inbox.map((m) => (
          <li key={m.id} className={`${m.read ? '' : 'unread'} ${m.id === open ? 'active' : ''}`} onClick={() => { m.read = true; setOpen(m.id); refresh(); }}>
            <span className={`cat cat-${m.category}`}>{m.category}</span>
            <span className="title">{m.title}</span>
            <span className="muted small">{formatDate(world.startDate, m.day, false)}</span>
          </li>
        ))}
      </ul>
      <article className="inbox-body panel">
        {msg ? (
          <>
            <h2>{msg.title}</h2>
            <div className="muted small">{formatDate(world.startDate, msg.day)}</div>
            <pre className="body">{msg.body}</pre>
            {msg.ref?.type === 'event' && <button onClick={() => go({ name: 'event', id: msg.ref!.id })}>View show report</button>}
            {offer && offer.status === 'pending' && (
              <div className="row">
                <button className="primary" onClick={() => { acceptTvOffer(world, offer.id); refresh(); }}>Accept deal</button>
                <button onClick={() => { declineTvOffer(world, offer.id); refresh(); }}>Decline</button>
              </div>
            )}
            {offer && offer.status !== 'pending' && <p className="muted">Offer {offer.status}.</p>}
          </>
        ) : <p className="muted">No messages.</p>}
      </article>
    </div>
  );
}
