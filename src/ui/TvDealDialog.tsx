import { useEffect, useRef, useState } from 'react';
import {
  type DealKind, type TvClause, type TvTalks, type TvTerms, type World, CLAUSE_TEXT, TV_LENGTHS, acceptTvTerms, canCarry, canShop, dealOf,
  counterTv, formatMoney, networkInterest, perWhat, pitchNetwork, regionName, roomFor, roomText, showDiscount, walkAwayTv,
} from '../engine';
import { Icon } from './art';

type Line = { text: string; tone: 'pos' | 'neg' | 'neutral' };

/** Pitch the company's TV or its specials to a network, and negotiate the deal. */
export function TvDealDialog({ world, covers, onClose, onDone }: { world: World; covers: DealKind; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [talks, setTalks] = useState<TvTalks | null>(null);
  const [ask, setAsk] = useState<TvTerms | null>(null);
  const [log, setLog] = useState<Line[]>([]);
  const [over, setOver] = useState<'signed' | 'walked' | null>(null);
  const per = perWhat(covers);
  const me = world.promotions[world.playerPromotionId];
  // Halfway through a deal only the network we're with will talk.
  const [with1] = useState(() => (canShop(world, covers) ? undefined : dealOf(world, me.id, covers)?.networkId));

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const nets = Object.values(world.networks)
    .filter((n) => canCarry(n, covers) && (!with1 || n.id === with1))
    .map((n) => ({ n, i: networkInterest(world, n, covers) }))
    .sort((a, b) => b.i.score - a.i.score || b.i.fee - a.i.fee);

  const pitch = (id: string) => {
    const r = pitchNetwork(world, id, covers);
    setLog([{ text: r.message, tone: r.talks ? 'pos' : 'neg' }]);
    if (r.talks) { setTalks(r.talks); setAsk({ ...r.talks.offer, fee: Math.round((r.talks.offer.fee * 1.2) / 500) * 500 }); }
    onDone();
  };

  const counter = () => {
    if (!talks || !ask) return;
    const r = counterTv(world, talks.id, ask);
    setLog((l) => [...l, { text: `You asked for ${formatMoney(ask.fee)} per ${per}, ${ask.weeks} weeks${ask.clauses.length < talks.offer.clauses.length ? ', fewer conditions' : ''}.`, tone: 'neutral' }, { text: r.message, tone: r.status === 'accepted' ? 'pos' : r.status === 'walked' ? 'neg' : 'neutral' }]);
    if (r.status === 'accepted') setOver('signed');
    if (r.status === 'walked') setOver('walked');
    setTalks({ ...world.tvTalks![talks.id] });
    onDone();
  };

  const toggleClause = (k: TvClause) => ask && setAsk({ ...ask, clauses: ask.clauses.includes(k) ? ask.clauses.filter((x) => x !== k) : [...ask.clauses, k] });
  const net = talks ? world.networks[talks.networkId] : undefined;
  const wanted = talks?.offer.clauses ?? [];
  const allClauses = net ? [...new Set([...wanted, ...(ask?.clauses ?? [])])] : [];

  return (
    <dialog ref={ref} className="seg-dialog nego tv-dialog" aria-labelledby="tv-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="nego-head">
        <span className="scrum-mic" aria-hidden="true"><Icon name="tv" size={26} /></span>
        <div>
          <h2 id="tv-title">{net ? `${covers === 'specials' ? 'Special events' : 'TV deal'} with ${net.name}` : covers === 'specials' ? 'Sell your special events' : with1 ? 'New terms for your TV deal' : 'Find a network'}</h2>
          <p className="small muted">{covers === 'specials' ? 'One deal for all your special events: a guaranteed fee and a bigger audience in place of PPV money.' : 'One deal for all your TV shows. Their interest depends on your audience, your recent shows and your press.'}</p>
        </div>
      </div>

      {!talks && (
        <ul className="net-pick">
          {nets.map(({ n, i }) => (
            <li key={n.id}>
              <div className="net-pick-main">
                <strong>{n.name}</strong> <span className="small muted">{n.type}, prestige {n.prestige}</span>
                <span className="small muted">{Object.entries(n.reach).map(([r, x]) => `${regionName(r as never)} ${x}%`).join(', ')}</span>
                <span className="small">{i.reasons.slice(0, 2).join(' ')}</span>
              </div>
              <div className="net-pick-side">
                <span className={`tag ${i.score >= 50 ? 'gold' : i.score >= 35 ? '' : 'bad'}`}>{i.label}</span>
                <span className="small muted">~{formatMoney(i.fee)}/{per}</span>
                <button className="pill small-pill primary" disabled={i.label === 'Not taking calls'} onClick={() => pitch(n.id)}>Pitch</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {talks && net && (
        <>
          <div className="nego-read">
            <div><span>Their offer</span><strong>{formatMoney(talks.offer.fee)}/{per}</strong></div>
            <div><span>{covers === 'specials' ? 'Specials a month' : 'Shows a week'}</span><strong>{talks.offer.shows}</strong></div>
            <div><span>Length</span><strong>{talks.offer.weeks} weeks</strong></div>
            <div><span>Target rating</span><strong>{talks.offer.target ? talks.offer.target.toFixed(2) : 'None'}</strong></div>
          </div>
          {wanted.length > 0 && (
            <p className="small muted">They want: {wanted.map((k) => `${CLAUSE_TEXT[k].name} (${CLAUSE_TEXT[k].rule})`).join(' ')} Each condition pays more; drop one and the money drops too. Break them three times and they cancel.</p>
          )}
          {!over && ask && (
            <div className="nego-form">
              <label>Fee per {per}
                <input type="number" min={500} step={500} value={ask.fee} onChange={(e) => setAsk({ ...ask, fee: Math.max(500, Number(e.target.value) || 0) })} />
              </label>
              {roomFor(net, covers) > 1 && (
                <label>{covers === 'specials' ? 'Specials a month' : 'Shows a week'}
                  <select value={ask.shows} onChange={(e) => {
                    const shows = Number(e.target.value);
                    setAsk({ ...ask, shows, fee: Math.round((ask.fee * showDiscount(covers, shows)) / showDiscount(covers, ask.shows) / 500) * 500 });
                  }}>
                    {Array.from({ length: roomFor(net, covers) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                  </select>
                </label>
              )}
              <label>Length
                <select value={ask.weeks} onChange={(e) => setAsk({ ...ask, weeks: Number(e.target.value) })}>
                  {TV_LENGTHS.map((wk) => <option key={wk} value={wk}>{wk === 104 ? '2 years' : wk === 52 ? '1 year' : '6 months'}</option>)}
                </select>
              </label>
              {talks.baseTarget > 0 && (
                <label className="check">
                  <input type="checkbox" checked={ask.target < talks.baseTarget * 0.95} onChange={(e) => setAsk({ ...ask, target: e.target.checked ? Math.round(talks.baseTarget * 0.8 * 100) / 100 : talks.baseTarget })} />
                  Ask for a lower target
                </label>
              )}
              {allClauses.map((k) => (
                <label key={k} className="check" title={CLAUSE_TEXT[k].rule}>
                  <input type="checkbox" checked={ask.clauses.includes(k)} onChange={() => toggleClause(k)} />
                  Accept {CLAUSE_TEXT[k].name.toLowerCase()}
                </label>
              ))}
            </div>
          )}
          {!over && ask && <p className="small muted">{roomText(covers, ask.shows)} {covers === 'specials' ? 'Any more than that are sold on PPV.' : 'Any more than that play to live crowds only.'}{roomFor(net, covers) > 1 ? ' More of them means a little less for each.' : ''}</p>}
          <ul className="nego-log" aria-live="polite">
            {log.map((l, i) => <li key={i} className={l.tone}>{l.text}</li>)}
          </ul>
        </>
      )}
      {!talks && log.length > 0 && <ul className="nego-log" aria-live="polite">{log.map((l, i) => <li key={i} className={l.tone}>{l.text}</li>)}</ul>}

      <div className="nego-actions">
        {talks && !over && <button className="pill ghost danger" onClick={() => { walkAwayTv(world, talks.id); setOver('walked'); onDone(); }}>Walk away</button>}
        <span className="spacer" />
        {talks && !over && (
          <>
            <button className="pill" onClick={counter}>Counter</button>
            <button className="pill primary" onClick={() => { acceptTvTerms(world, talks.id); setOver('signed'); setLog((l) => [...l, { text: `Deal signed: ${formatMoney(talks.offer.fee)} per ${per}.`, tone: 'pos' }]); onDone(); }}>
              Accept {formatMoney(talks.offer.fee)}
            </button>
          </>
        )}
        {(over || !talks) && <button className={`pill ${over === 'signed' ? 'primary' : 'ghost'}`} onClick={onClose}>{over ? 'Done' : 'Close'}</button>}
      </div>
    </dialog>
  );
}
