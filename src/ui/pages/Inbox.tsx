import { useState } from 'react';
import type { GameCtx } from '../App';
import { acceptTvOffer, answerInbox, declineTvOffer, formatDate, moraleLabel, needsAnswer } from '../../engine';
import { Avatar } from '../art';

export function InboxPage({ world, refresh, go }: GameCtx) {
  const [open, setOpen] = useState<string | null>(world.inbox[0]?.id ?? null);
  const msg = world.inbox.find((m) => m.id === open);
  const offer = msg?.ref?.type === 'tv_offer' ? world.tvOffers[msg.ref.id] : undefined;
  const who = msg?.ref?.type === 'wrestler' ? world.wrestlers[msg.ref.id] : undefined;
  const [outcome, setOutcome] = useState<Record<string, string>>({});

  return (
    <div className="inbox">
      <ul className="inbox-list">
        {world.inbox.map((m) => (
          <li key={m.id} className={`${m.read ? '' : 'unread'} ${m.id === open ? 'active' : ''} ${needsAnswer(m) ? 'needs' : ''}`} onClick={() => { m.read = true; setOpen(m.id); refresh(); }}>
            <span className={`cat cat-${m.category}`}>{m.category}</span>
            <span className="title">{m.title}</span>
            <span className="muted small">{formatDate(world.startDate, m.day, false)}</span>
          </li>
        ))}
      </ul>
      <article className="inbox-body panel">
        {msg ? (
          <>
            {who ? (
              <div className="msg-from">
                <Avatar w={who} size={56} />
                <div>
                  <h2>{msg.title}</h2>
                  <div className="muted small">{formatDate(world.startDate, msg.day)} · now {moraleLabel(who.morale).toLowerCase()}</div>
                </div>
              </div>
            ) : (
              <>
                <h2>{msg.title}</h2>
                <div className="muted small">{formatDate(world.startDate, msg.day)}</div>
              </>
            )}
            <pre className="body">{msg.body}</pre>
            {msg.actions && (
              msg.answered ? (
                <p className="answered small">You replied: <b>{msg.actions.find((a) => a.id === msg.answered)?.label}</b>{outcome[msg.id] ? `. ${outcome[msg.id]}` : ''}</p>
              ) : (
                <div className="reply">
                  <span className="muted small">Your reply</span>
                  <div className="row">
                    {msg.actions.map((a, i) => (
                      <button key={a.id} className={i === 0 ? 'primary' : ''} onClick={() => {
                        const o = answerInbox(world, msg.id, a.id);
                        setOutcome((x) => ({ ...x, [msg.id]: o }));
                        refresh();
                      }}>{a.label}</button>
                    ))}
                  </div>
                </div>
              )
            )}
            {who && <button className="ghost" onClick={() => go({ name: 'wrestler', id: who.id })}>Open {who.name}'s profile</button>}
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
