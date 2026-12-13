import { Linked, WLink } from '../links';
import { useState } from 'react';
import type { GameCtx } from '../App';
import { type InboxMessage, acceptTvOffer, answerInbox, declineTvOffer, formatDate, moraleLabel, needsAnswer, nextPlayerShow, settleContractMessages, farewellDraft, titleBookingDraft } from '../../engine';
import { Avatar } from '../art';

type Filter = 'all' | 'reply' | 'unread' | 'roster' | 'contract' | 'show' | 'tv' | 'money';

const FILTERS: [Filter, string, (m: InboxMessage) => boolean][] = [
  ['all', 'All', () => true],
  ['reply', 'Needs a reply', needsAnswer],
  ['unread', 'Unread', (m) => !m.read],
  ['roster', 'Roster', (m) => m.category === 'roster' || m.category === 'injury'],
  ['contract', 'Contracts', (m) => m.category === 'contract'],
  ['show', 'Shows', (m) => m.category === 'show'],
  ['tv', 'TV', (m) => m.category === 'tv'],
  ['money', 'Money', (m) => m.category === 'finance'],
];

export function InboxPage({ world, refresh, go, openId }: GameCtx & { openId?: string }) {
  const [filter, setFilter] = useState<Filter>(() => (world.inbox.some(needsAnswer) ? 'reply' : 'all'));
  const test = FILTERS.find(([k]) => k === filter)![2];
  const list = world.inbox.filter(test);
  const [open, setOpen] = useState<string | null>(() => {
    const target = openId && world.inbox.find((m) => m.id === openId);
    if (target) target.read = true;
    return target ? target.id : list[0]?.id ?? world.inbox[0]?.id ?? null;
  });
  const msg = world.inbox.find((m) => m.id === open);
  const offer = msg?.ref?.type === 'tv_offer' ? world.tvOffers[msg.ref.id] : undefined;
  const who = msg?.ref?.type === 'wrestler' ? world.wrestlers[msg.ref.id] : undefined;
  const [outcome, setOutcome] = useState<Record<string, string>>({});

  return (
    <div className="inbox-page">
      <div className="inbox-filters">
        <div className="segmented inbox-chips" role="radiogroup" aria-label="Show">
          {FILTERS.map(([k, label, t]) => {
            const n = k === 'reply' || k === 'unread' ? world.inbox.filter(t).length : 0;
            return (
              <button key={k} role="radio" aria-checked={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
                {label}{n > 0 && <span className="chip-n">{n}</span>}
              </button>
            );
          })}
        </div>
        <span className="spacer" />
        <button className="pill ghost" disabled={!world.inbox.some((m) => !m.read)} onClick={() => { for (const m of world.inbox) m.read = true; refresh(); }}>Mark all read</button>
      </div>
    <div className="inbox">
      <ul className="inbox-list">
        {list.length === 0 && <li className="empty muted">{filter === 'reply' ? 'Nobody is waiting on you.' : 'Nothing here.'}</li>}
        {list.map((m) => (
          <li key={m.id} className={`${m.read ? '' : 'unread'} ${m.id === open ? 'active' : ''} ${needsAnswer(m) ? 'needs' : ''}`} onClick={() => { m.read = true; setOpen(m.id); refresh(); if (window.matchMedia('(max-width: 860px)').matches) requestAnimationFrame(() => document.querySelector('.inbox-body')?.scrollIntoView({ block: 'start' })); }}>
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
                <WLink id={who.id}><Avatar w={who} size={56} /></WLink>
                <div>
                  <h2><Linked text={msg.title} /></h2>
                  <div className="muted small">{formatDate(world.startDate, msg.day)} · now {moraleLabel(who.morale).toLowerCase()}</div>
                </div>
              </div>
            ) : (
              <>
                <h2><Linked text={msg.title} /></h2>
                <div className="muted small">{formatDate(world.startDate, msg.day)}</div>
              </>
            )}
            <pre className="body"><Linked text={msg.body} /></pre>
            {msg.actions && (
              msg.answered ? (
                <p className="answered small">{msg.answered === 'signed' ? 'Settled: they signed.' : msg.answered === 'skip' ? 'No longer relevant.' : msg.answered === 'elsewhere' ? 'No longer relevant: they signed elsewhere.' : msg.answered === 'offered' ? 'You made them an offer.' : msg.answered === 'pass' ? 'You passed on them.' : <>You replied: <b>{msg.actions.find((a) => a.id === msg.answered)?.label ?? msg.answered}</b></>}{outcome[msg.id] ? `. ${outcome[msg.id]}` : ''}</p>
              ) : (
                <div className="reply">
                  <span className="muted small">Your reply</span>
                  <div className="row">
                    {msg.actions.map((a, i) => (
                      <button key={a.id} className={i === 0 ? 'primary' : ''} onClick={() => {
                        if (a.id === 'open_contract') { go({ name: 'wrestler', id: msg.ref!.id, negotiate: true }); return; }
                        if (a.id === 'pass' && msg.ref) { settleContractMessages(world, msg.ref.id, 'pass'); refresh(); return; }
                        const o = answerInbox(world, msg.id, a.id);
                        const next0 = nextPlayerShow(world);
                        setOutcome((x) => ({ ...x, [msg.id]: o }));
                        refresh();
                        // Title replies that need a match: straight to the next show with it drafted.
                        if (a.id.startsWith('fu_book:')) { go({ name: 'booking', id: a.id.slice(8) }); return; }
                        const leaving = msg.topic?.startsWith('retire:') ? world.wrestlers[msg.topic.slice(7)] : undefined;
                        if (leaving?.farewell && next0) { go({ name: 'booking', id: next0.id, fromIdea: { seg: farewellDraft(world, leaving), postId: '' } }); return; }
                        const draft = msg.topic ? titleBookingDraft(world, msg.topic, a.id) : undefined;
                        const next = draft && nextPlayerShow(world);
                        if (draft && next) go({ name: 'booking', id: next.id, fromIdea: { seg: draft, postId: '' } });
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
    </div>
  );
}
