import { Linked } from './links';
import { useEffect, useRef, useState } from 'react';
import {
  type ClauseKey, type ContractClauses, type ContractOffer, type Wrestler, type World, CLAUSES, CONTRACT_LENGTHS, clauseWants, contractWith, contractsOf, defaultClause,
  defaultExclusive, demands, formatDate, formatMoney, negotiate, openToSideDeals, policyAllows, settleContractMessages, termsText, worksFor,
} from '../engine';
import { Avatar } from './art';

const lengthLabel = (weeks: number) => (weeks % 52 === 0 ? `${weeks / 52} year${weeks === 52 ? '' : 's'}` : `${weeks} weeks`);

/** How keen they are, in words. */
function keenness(interest: number) {
  return interest >= 75 ? 'Eager to sign' : interest >= 55 ? 'Open to it' : interest >= 35 ? 'Lukewarm' : interest >= 15 ? 'Reluctant' : 'Not interested';
}

/** Contract talks, in a modal. Works for renewals and for free agents. */
export function NegotiationDialog({ world, w, onClose, onDone }: { world: World; w: Wrestler; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const me = world.playerPromotionId;
  const renewing = worksFor(w, me);
  const p = world.promotions[me];
  const current = contractWith(w, me);
  const open = !renewing && openToSideDeals(w);
  const [type, setType] = useState<ContractOffer['type']>(current?.type ?? (open || p.size === 'local' ? 'per_appearance' : 'written'));
  const [exclusive, setExclusive] = useState<boolean>(() => {
    if (current) return policyAllows(p, current.exclusive) ? current.exclusive : !current.exclusive;
    if (open && policyAllows(p, false)) return false;
    return defaultExclusive(p, type);
  });
  const [clauses, setClauses] = useState<ContractClauses>(() => ({ ...(current?.clauses ?? {}) }));
  const cl = Object.keys(clauses).length ? clauses : undefined;
  const ask = demands(world, w, me, type, undefined, exclusive, cl);
  const [weeks, setWeeks] = useState(ask.weeks);
  const want = demands(world, w, me, type, weeks, exclusive, cl);
  const wants = clauseWants(w);
  const others = contractsOf(w).filter((c) => c.promotionId !== me).map((c) => world.promotions[c.promotionId]);
  const toggle = (k: ClauseKey) => { setClauses((c) => { const n = { ...c }; if (n[k] !== undefined) delete n[k]; else Object.assign(n, defaultClause(k, amount, type)); return n; }); setCounter(null); };
  const setClause = (patch: ContractClauses) => { setClauses((c) => ({ ...c, ...patch })); setCounter(null); };
  // Open a little under their asking price, like a real negotiation.
  const [amount, setAmount] = useState(() => Math.round((want.amount * 0.9) / 50) * 50);
  const [log, setLog] = useState<{ text: string; tone: 'pos' | 'neg' | 'neutral' }[]>([]);
  const [counter, setCounter] = useState<ContractOffer | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const step = want.amount >= 5000 ? 250 : 50;
  const offer = (o: ContractOffer) => {
    const r = negotiate(world, w.id, me, o);
    setLog((l) => [...l, { text: `You offered ${termsText(o)}.`, tone: 'neutral' }, { text: r.message, tone: r.status === 'accepted' ? 'pos' : r.status === 'counter' ? 'neutral' : 'neg' }]);
    setCounter(r.status === 'counter' ? r.counter : null);
    if (r.status === 'accepted') { setDone(true); onDone(); }
  };

  const rival = w.rivalOffer ? world.promotions[w.rivalOffer.promotionId] : undefined;
  return (
    <dialog ref={ref} className="seg-dialog nego" aria-labelledby="nego-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="nego-head">
        <Avatar w={w} size={64} />
        <div>
          <h2 id="nego-title">{renewing ? `Re-sign ${w.name}` : `Sign ${w.name}`}</h2>
          <p className="small muted">
            {renewing && current ? <>Current deal: {termsText({ ...current, weeks: 52 }).replace(/ for .*/, '')}, ends {formatDate(world.startDate, current.endDay, false)}.</>
              : open ? `Works for ${others.map((o) => o.name).join(', ')} on non-exclusive deals. You can sign them now.`
              : w.contract ? `Under contract with ${world.promotions[w.contract.promotionId].name} until ${formatDate(world.startDate, w.contract.endDay, false)}. A deal now starts when that one ends.` : 'Free agent.'}
          </p>
        </div>
      </div>

      <div className="nego-read">
        <div><span>Mood</span><strong className={want.interest >= 55 ? 'pos' : want.interest >= 35 ? 'warn' : 'neg'}>{keenness(want.interest)}</strong></div>
        <div><span>Looking for</span><strong>about {formatMoney(Math.round(want.amount / 100) * 100)}</strong></div>
        <div><span>Prefers</span><strong>{lengthLabel(ask.weeks)}</strong></div>
      </div>
      {rival && w.rivalOffer && <p className="nego-rival small">{rival.name} has offered {termsText(w.rivalOffer)}. They'll want at least that.</p>}

      {!done ? (
        <div className="nego-form">
          <div className="segmented" role="radiogroup" aria-label="Contract type">
            {(['written', 'per_appearance'] as const).map((t) => (
              <button key={t} role="radio" aria-checked={type === t} className={type === t ? 'on' : ''} onClick={() => {
                setType(t);
                setAmount(Math.round((demands(world, w, me, t, weeks, exclusive, cl).amount * 0.9) / 50) * 50);
                setCounter(null);
              }}>{t === 'written' ? 'Weekly salary' : 'Per appearance'}</button>
            ))}
          </div>
          <div className="segmented" role="radiogroup" aria-label="Exclusivity">
            {[true, false].map((x) => (
              <button key={String(x)} role="radio" aria-checked={exclusive === x} className={exclusive === x ? 'on' : ''} disabled={!policyAllows(p, x)}
                title={!policyAllows(p, x) ? `${p.name} only signs ${x ? 'non-exclusive' : 'exclusive'} deals (Company page).` : undefined}
                onClick={() => { setExclusive(x); setCounter(null); }}>{x ? 'Exclusive' : 'Non-exclusive'}</button>
            ))}
          </div>
          {open && <p className="small muted nego-note">{exclusive ? `Exclusive: they leave ${others.map((o) => o.abbr).join(', ')}.` : `Side deal: they keep working for ${others.map((o) => o.abbr).join(', ')} and can't be booked by both on the same night.`}</p>}
          <label>Length
            <select value={weeks} onChange={(e) => { setWeeks(Number(e.target.value)); setCounter(null); }}>
              {CONTRACT_LENGTHS.map((n) => <option key={n} value={n}>{lengthLabel(n)}</option>)}
            </select>
          </label>
          <fieldset className="nego-clauses">
            <legend>Clauses</legend>
            {CLAUSES.map((c) => {
              const on = clauses[c.key] !== undefined;
              return (
                <div key={c.key} className={`nego-clause ${on ? 'on' : ''}`}>
                  <label className="check" title={c.blurb}>
                    <input type="checkbox" checked={on} onChange={() => toggle(c.key)} />
                    <span>{c.label}{wants.includes(c.key) && <span className="tag">They want it</span>}</span>
                  </label>
                  {on && c.key === 'dates' && (
                    <select aria-label="Dates every 4 weeks" value={clauses.dates} onChange={(e) => setClause({ dates: Number(e.target.value) })}>
                      {[1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n} every 4 weeks</option>)}
                    </select>
                  )}
                  {on && c.key === 'noCompete' && (
                    <select aria-label="Non-compete length" value={clauses.noCompete} onChange={(e) => setClause({ noCompete: Number(e.target.value) })}>
                      {[8, 13, 26, 52].map((n) => <option key={n} value={n}>{n} weeks</option>)}
                    </select>
                  )}
                  {on && (c.key === 'ppvBonus' || c.key === 'buyout') && (
                    <input type="number" min={0} step={50} aria-label={c.key === 'ppvBonus' ? 'Bonus per special event' : 'Buyout fee'} value={clauses[c.key]}
                      onChange={(e) => setClause({ [c.key]: Math.max(0, Number(e.target.value) || 0) })} />
                  )}
                  {on && <span className="small muted nego-blurb">{c.blurb}</span>}
                </div>
              );
            })}
          </fieldset>
          <label>{type === 'written' ? 'Per week' : 'Per show'}
            <span className="stepper">
              <button className="pill ghost" aria-label="Less" onClick={() => setAmount((a) => Math.max(50, a - step))}>−</button>
              <input type="number" min={50} step={step} value={amount} onChange={(e) => setAmount(Math.max(50, Number(e.target.value) || 0))} />
              <button className="pill ghost" aria-label="More" onClick={() => setAmount((a) => a + step)}>+</button>
            </span>
          </label>
        </div>
      ) : null}

      {log.length > 0 && (
        <ul className="nego-log" aria-live="polite">
          {log.map((l, i) => <li key={i} className={l.tone}><Linked text={l.text} /></li>)}
        </ul>
      )}

      <div className="nego-actions">
        {done ? (
          <button className="pill primary" onClick={onClose}>Done</button>
        ) : (
          <>
            <button className="pill ghost" onClick={() => { settleContractMessages(world, w.id, 'pass'); onClose(); }}>Walk away</button>
            <span className="spacer" />
            {counter && <button className="pill" onClick={() => offer(counter)}>Accept {formatMoney(counter.amount)}</button>}
            <button className="pill primary" onClick={() => offer({ type, amount, weeks, exclusive, ...(cl ? { clauses: cl } : {}) })}>Make offer</button>
          </>
        )}
      </div>
    </dialog>
  );
}
