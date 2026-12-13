import { Linked } from './links';
import { useEffect, useRef, useState } from 'react';
import {
  type ContractOffer, type Wrestler, type World, CONTRACT_LENGTHS, demands, formatDate, formatMoney, negotiate, settleContractMessages, termsText,
} from '../engine';
import { Avatar } from './art';
import { worksFor } from '../engine';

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
  const [type, setType] = useState<ContractOffer['type']>(w.contract?.type ?? (world.promotions[me].size === 'local' ? 'per_appearance' : 'written'));
  const ask = demands(world, w, me, type);
  const [weeks, setWeeks] = useState(ask.weeks);
  const want = demands(world, w, me, type, weeks);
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
            {renewing && w.contract ? <>Current deal: {termsText({ ...w.contract, weeks: 52 }).replace(/ for .*/, '')}, ends {formatDate(world.startDate, w.contract.endDay, false)}.</> : w.contract ? `Under contract with ${world.promotions[w.contract.promotionId].name} until ${formatDate(world.startDate, w.contract.endDay, false)}. A deal now starts when that one ends.` : 'Free agent.'}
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
                setAmount(Math.round((demands(world, w, me, t, weeks).amount * 0.9) / 50) * 50);
                setCounter(null);
              }}>{t === 'written' ? 'Weekly salary' : 'Per appearance'}</button>
            ))}
          </div>
          <label>Length
            <select value={weeks} onChange={(e) => { setWeeks(Number(e.target.value)); setCounter(null); }}>
              {CONTRACT_LENGTHS.map((n) => <option key={n} value={n}>{lengthLabel(n)}</option>)}
            </select>
          </label>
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
            <button className="pill primary" onClick={() => offer({ type, amount, weeks })}>Make offer</button>
          </>
        )}
      </div>
    </dialog>
  );
}
