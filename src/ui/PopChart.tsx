import { type PointerEvent, useState } from 'react';
import { type Promotion, type RegionId, type World, REGIONS, formatDate, popularitySeries, regionName } from '../engine';

const MAIN = '#f25a47';
const OTHER = '#5b94f0';

interface Series { label: string; color: string; points: { day: number; pop: number }[] }

/** Popularity over time: one line, or two when comparing with your own company. */
function PopChart({ world, series }: { world: World; series: Series[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const base = series[0].points;
  if (base.length < 3) return <p className="muted small">Popularity is recorded every week. Check back in a few weeks to see the trend.</p>;
  const W = 620, H = 190, L = 30, R = 64, T = 10, B = 24;
  const all = series.flatMap((s) => s.points.map((p) => p.pop));
  const lo = Math.max(0, Math.floor(Math.min(...all) / 10) * 10 - 5);
  const hi = Math.min(100, Math.ceil(Math.max(...all) / 10) * 10 + 5);
  const d0 = base[0].day, d1 = base[base.length - 1].day;
  const x = (day: number) => L + ((day - d0) / Math.max(1, d1 - d0)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - T - B);
  const path = (pts: Series['points']) => pts.filter((p) => p.day >= d0).map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.pop).toFixed(1)}`).join('');
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  const at = (s: Series, day: number) => s.points.find((p) => p.day === day) ?? s.points[s.points.length - 1];
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const day = d0 + ((e.clientX - r.left) / r.width) * (d1 - d0);
    let best = 0;
    base.forEach((p, i) => { if (Math.abs(p.day - day) < Math.abs(base[best].day - day)) best = i; });
    setHover(best);
  };
  // End labels: nudge apart when the lines finish close together.
  const ends = series.map((s) => ({ s, v: s.points[s.points.length - 1].pop, yy: y(s.points[s.points.length - 1].pop) }));
  if (ends.length === 2 && Math.abs(ends[0].yy - ends[1].yy) < 13) {
    const [a, b] = ends[0].yy < ends[1].yy ? [ends[0], ends[1]] : [ends[1], ends[0]];
    const mid = (a.yy + b.yy) / 2; a.yy = mid - 7; b.yy = mid + 7;
  }
  const hd = hover !== null ? base[hover].day : null;
  return (
    <div className="dev-chart">
      {series.length > 1 && (
        <div className="legend small">{series.map((s) => <span key={s.label}><i style={{ background: s.color }} /> {s.label}</span>)}</div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
        aria-label={series.map((s) => `${s.label}: from ${s.points[0].pop.toFixed(0)} to ${s.points[s.points.length - 1].pop.toFixed(0)}`).join('; ')}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" />
            <text x={L - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" className="axis">{t}</text>
          </g>
        ))}
        <text x={L} y={H - 6} className="axis">{formatDate(world.startDate, d0, false)}</text>
        <text x={W - R} y={H - 6} textAnchor="end" className="axis">Today</text>
        {[...series].reverse().map((s) => <path key={s.label} d={path(s.points)} stroke={s.color} className="series" />)}
        {ends.map(({ s, v, yy }) => (
          <text key={s.label} x={W - R + 8} y={yy} dominantBaseline="middle" className="end-label">{series.length > 1 ? `${s.label} ` : ''}{v.toFixed(0)}</text>
        ))}
        {hd !== null && (
          <g>
            <line x1={x(hd)} x2={x(hd)} y1={T} y2={H - B} className="crosshair" />
            {series.map((s) => <circle key={s.label} cx={x(hd)} cy={y(at(s, hd).pop)} r={4.5} fill={s.color} className="dot" />)}
          </g>
        )}
        <rect x={L} y={0} width={W - L - R} height={H} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {hd !== null && (
        <div className="dev-tip small" style={{ left: `${(x(hd) / W) * 100}%` }}>
          <b>{formatDate(world.startDate, hd, false)}</b>
          {series.map((s) => <span key={s.label}>{series.length > 1 ? `${s.label} ` : 'Popularity '}{at(s, hd).pop.toFixed(1)}</span>)}
        </div>
      )}
    </div>
  );
}

/** A promotion's popularity: the trend in one region (home by default) and where it stands everywhere. */
export function PopularityPanel({ world, p }: { world: World; p: Promotion }) {
  const [region, setRegion] = useState<RegionId>(p.homeRegion);
  const me = world.promotions[world.playerPromotionId];
  const own = popularitySeries(world, p, region);
  const series: Series[] = [{ label: p.abbr, color: MAIN, points: own }];
  if (p.id !== me.id) series.push({ label: me.abbr, color: OTHER, points: popularitySeries(world, me, region) });
  const first = own[0].pop, last = own[own.length - 1].pop;
  const change = Math.round((last - first) * 10) / 10;
  return (
    <section className="panel pop-panel">
      <div className="panel-head">
        <h3>Popularity</h3>
        <select className="fsel" aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value as RegionId)}>
          {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.name}{r.id === p.homeRegion ? ' (home)' : ''}</option>)}
        </select>
      </div>
      <p className="small muted">
        {own.length >= 3
          ? <>In {regionName(region)}: <b className={change > 0 ? 'pos' : change < 0 ? 'neg' : ''}>{change > 0 ? '+' : ''}{change}</b> since {formatDate(world.startDate, own[0].day, false)}.</>
          : `In ${regionName(region)}: ${last.toFixed(0)}.`}
      </p>
      <PopChart world={world} series={series} />
      <ul className="pop-regions">
        {[...REGIONS].sort((a, b) => p.popularity[b.id] - p.popularity[a.id]).map((r) => (
          <li key={r.id} className={r.id === region ? 'on' : ''}>
            <button className="linkish" onClick={() => setRegion(r.id)}>{r.name}</button>
            <span className="pop-bar"><span style={{ width: `${p.popularity[r.id]}%` }} /></span>
            <b>{Math.round(p.popularity[r.id])}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
