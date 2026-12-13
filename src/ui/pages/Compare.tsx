import { type ReactNode, useMemo, useState } from 'react';
import type { GameCtx } from '../App';
import { Avatar, Icon } from '../art';
import { PLink, WLink } from '../links';
import { setCompare, toggleCompare, useCompare } from '../compare';
import {
  type Attributes, type Wrestler, COMPARE_MAX, STYLE_PROFILES, abilityStars, ageOf, askingSalary, formatDate, formatMoney, headToHead,
  inRingRating, matchStyleOf, moraleLabel, overallRating, popularityIn, potentialEstimate, promoRating, regionName, starPowerRating,
  starsLabel, stats, styleFit,
} from '../../engine';

const GROUPS: [string, (keyof Attributes)[]][] = [
  ['In-ring', ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety']],
  ['Physical', ['stamina', 'strength', 'agility', 'toughness']],
  ['Entertainment', ['charisma', 'mic', 'acting', 'starQuality']],
];
const LABEL: Partial<Record<keyof Attributes, string>> = { starQuality: 'Star quality' };
const label = (k: keyof Attributes) => LABEL[k] ?? k.charAt(0).toUpperCase() + k.slice(1);
const STYLE: Record<Wrestler['style'], string> = {
  technician: 'Technician', brawler: 'Brawler', highflyer: 'High flyer', powerhouse: 'Powerhouse', allrounder: 'All-rounder', entertainer: 'Entertainer', hardcore: 'Hardcore',
};
const POSITION: Record<Wrestler['cardPosition'], string> = {
  main: 'Main eventer', upper: 'Upper card', mid: 'Midcard', lower: 'Lower card', opener: 'Opener', jobber: 'Enhancement talent',
};

interface Row { label: string; values: (number | null)[]; show?: (v: number, i: number) => ReactNode; lowerIsBetter?: boolean; bar?: boolean; hint?: string }

/** Side by side: two to four wrestlers, the numbers that decide who to book or sign. */
export function ComparePage({ world, go }: GameCtx) {
  const ids = useCompare().filter((id) => world.wrestlers[id]);
  const ws = ids.map((id) => world.wrestlers[id]);
  const me = world.promotions[world.playerPromotionId];
  const region = me.homeRegion;
  const style = matchStyleOf(world, me.id);
  const pairs = useMemo(() => headToHead(world, ids), [world, ids.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows: [string, Row[]][] = [
    ['Overview', [
      { label: 'Overall', values: ws.map((w) => overallRating(w.attrs)), bar: true },
      { label: 'In-ring', values: ws.map((w) => inRingRating(w.attrs)), bar: true },
      { label: 'Promos', values: ws.map((w) => promoRating(w.attrs)), bar: true },
      { label: 'Star power', values: ws.map((w) => starPowerRating(w.attrs)), bar: true },
      { label: `Popularity in ${regionName(region)}`, values: ws.map((w) => popularityIn(w, region)), bar: true },
      { label: 'Potential (scouts)', values: ws.map((w) => potentialEstimate(world, w).mid), show: (v) => `${abilityStars(v)}★`, hint: 'What the scouts think they can reach' },
      { label: 'Fits your crowd', values: ws.map((w) => styleFit(w.attrs, style)), show: (v) => (v >= 0 ? `+${v.toFixed(1)}` : v.toFixed(1)), hint: `${STYLE_PROFILES[style].label}: + means your fans like what they do best` },
      { label: 'Age', values: ws.map((w) => ageOf(w, world.day)), show: (v) => String(Math.floor(v)), lowerIsBetter: true },
    ]],
    ...GROUPS.map(([g, keys]) => [g, keys.map((k) => ({ label: label(k), values: ws.map((w) => w.attrs[k]), bar: true }))] as [string, Row[]]),
    ['Condition', [
      { label: 'Condition', values: ws.map((w) => w.condition), bar: true },
      { label: 'Morale', values: ws.map((w) => (w.contract?.promotionId === me.id ? w.morale ?? null : null)), show: (v) => `${moraleLabel(v)} (${Math.round(v)})`, hint: 'Only known for your own roster' },
    ]],
    ['Record', [
      { label: 'Matches', values: ws.map((w) => stats(w).matches), show: (v, i) => { const s = stats(ws[i]); return `${v} (${s.wins}-${s.losses}-${s.draws})`; } },
      { label: 'Win rate', values: ws.map((w) => { const s = stats(w); return s.matches ? (s.wins / s.matches) * 100 : null; }), show: (v) => `${Math.round(v)}%` },
      { label: 'Average match', values: ws.map((w) => { const s = stats(w); return s.matches ? s.ratingSum / s.matches : null; }), show: (v) => starsLabel(v) },
      { label: 'Best match', values: ws.map((w) => (stats(w).matches ? stats(w).best : null)), show: (v) => starsLabel(v) },
      { label: 'Main events', values: ws.map((w) => stats(w).mainEvents) },
      { label: 'Title wins', values: ws.map((w) => stats(w).titleWins) },
    ]],
    ['Money', [
      { label: 'Paid now', values: ws.map((w) => w.contract?.amount ?? null), show: (v, i) => `${formatMoney(v)}${ws[i].contract?.type === 'per_appearance' ? ' a show' : ' a week'}`, lowerIsBetter: true },
      { label: 'Would ask you for', values: ws.map((w) => askingSalary(w, me.size, region)), show: (v) => `${formatMoney(v)} a week`, lowerIsBetter: true },
    ]],
  ];

  const add = (id: string) => { if (id) toggleCompare(id); };

  return (
    <div className="compare-page">
      <div className="row compare-head">
        <p className="muted small">{ws.length < 2 ? 'Pick at least two wrestlers to compare.' : `Comparing ${ws.length}. The best value in each row is highlighted.`}</p>
        <span className="spacer" />
        {ws.length < COMPARE_MAX && <WrestlerPicker world={world} exclude={ids} onPick={add} />}
        {ws.length > 0 && <button className="pill ghost" onClick={() => setCompare([])}>Clear all</button>}
      </div>

      {ws.length > 0 && (
        <div className="compare-scroll">
          <table className="compare-table" style={{ ['--cols' as string]: ws.length }}>
            <thead>
              <tr>
                <th />
                {ws.map((w) => (
                  <th key={w.id} className="cmp-who">
                    <button className="icon-btn cmp-remove" aria-label={`Remove ${w.name}`} onClick={() => toggleCompare(w.id)}><Icon name="close" size={14} /></button>
                    <button className="cmp-face" onClick={() => go({ name: 'wrestler', id: w.id })} aria-label={`Open ${w.name}`}><Avatar w={w} size={56} /></button>
                    <WLink id={w.id}><span className="cmp-name">{w.name}</span></WLink>
                    <span className="small muted">
                      {w.contract ? <PLink id={w.contract.promotionId} /> : 'Free agent'}
                      {w.contract && <>, until {formatDate(world.startDate, w.contract.endDay, false)}</>}
                    </span>
                    <span className="small muted">{w.alignment === 'face' ? 'Face' : w.alignment === 'heel' ? 'Heel' : 'Tweener'}, {STYLE[w.style]}, {POSITION[w.cardPosition]}</span>
                  </th>
                ))}
              </tr>
            </thead>
            {rows.map(([group, list]) => (
              <tbody key={group}>
                <tr className="cmp-group"><th colSpan={ws.length + 1}>{group}</th></tr>
                {list.map((r) => <CompareRow key={r.label} row={r} />)}
              </tbody>
            ))}
          </table>
        </div>
      )}

      {pairs.length > 0 && (
        <section className="panel cmp-pairs">
          <div className="panel-head"><h3>Head to head</h3></div>
          <p className="small muted">A 12-minute one-on-one on your TV, in front of your crowd. Chemistry is left out: you only find that out by booking them together.</p>
          <ul>
            {[...pairs].sort((x, y) => y.avg - x.avg).map((p) => (
              <li key={p.a + p.b}>
                <span><WLink id={p.a}>{world.wrestlers[p.a].name}</WLink> vs <WLink id={p.b}>{world.wrestlers[p.b].name}</WLink></span>
                <span className="cmp-rating"><b>{starsLabel(p.avg)}</b> <span className="small muted">usually {starsLabel(p.low)} to {starsLabel(p.high)}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CompareRow({ row }: { row: Row }) {
  const known = row.values.filter((v): v is number => v !== null);
  const best = known.length > 1 ? (row.lowerIsBetter ? Math.min(...known) : Math.max(...known)) : null;
  const tie = best !== null && known.filter((v) => Math.round(v * 10) === Math.round(best * 10)).length === known.length;
  return (
    <tr>
      <th scope="row" title={row.hint}>{row.label}</th>
      {row.values.map((v, i) => (
        <td key={i} className={best !== null && !tie && v !== null && Math.round(v * 10) === Math.round(best * 10) ? 'best' : ''}>
          {v === null ? <span className="muted">–</span> : (
            <span className="cmp-val">
              {row.bar && <span className="cmp-bar" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, v))}%` }} /></span>}
              <span>{row.show ? row.show(v, i) : Math.round(v)}</span>
            </span>
          )}
        </td>
      ))}
    </tr>
  );
}

function WrestlerPicker({ world, exclude, onPick }: { world: GameCtx['world']; exclude: string[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const me = world.playerPromotionId;
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    return Object.values(world.wrestlers)
      .filter((w) => !w.retired && !exclude.includes(w.id) && w.name.toLowerCase().includes(t))
      .sort((a, b) => Number(b.contract?.promotionId === me) - Number(a.contract?.promotionId === me) || a.name.localeCompare(b.name))
      .slice(0, 8);
  }, [q, world, exclude, me]);
  return (
    <div className="cmp-picker">
      <input className="fsearch" value={q} placeholder="Add a wrestler to compare" aria-label="Add a wrestler to compare" onChange={(e) => setQ(e.target.value)} />
      {matches.length > 0 && (
        <ul className="cmp-suggest" role="listbox">
          {matches.map((w) => (
            <li key={w.id} role="option" aria-selected="false" onClick={() => { onPick(w.id); setQ(''); }}>
              <Avatar w={w} size={28} /> <span>{w.name}</span> <span className="small muted">{w.contract ? world.promotions[w.contract.promotionId]?.abbr : 'Free agent'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
