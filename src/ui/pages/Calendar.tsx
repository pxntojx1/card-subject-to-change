import { useState } from 'react';
import type { GameCtx } from '../App';
import { ShowsPanel } from '../ShowsPanel';
import { dateOf, formatDate, monthName, weekday } from '../../engine';

export function CalendarPage({ world, go, refresh }: GameCtx) {
  const [onlyMine, setOnlyMine] = useState(true);
  const start = world.day - weekday(world.startDate, world.day); // Sunday of this week
  const days = Array.from({ length: 42 }, (_, i) => start + i);
  const events = Object.values(world.events).filter((e) => !onlyMine || e.promotionId === world.playerPromotionId);
  const first = dateOf(world.startDate, start);

  return (
    <div>
      <ShowsPanel world={world} refresh={refresh} />
      <div className="row cal-title">
        <h2>{monthName(first.getUTCMonth())} {first.getUTCFullYear()}</h2>
        <label className="small"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only my promotion</label>
      </div>
      <div className="calendar">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="cal-head">{d}</div>)}
        {days.map((d) => {
          const evs = events.filter((e) => e.day === d);
          const date = dateOf(world.startDate, d);
          return (
            <div key={d} className={`cal-day ${d === world.day ? 'today' : ''} ${d < world.day ? 'past' : ''}`}>
              <div className="cal-date">{date.getUTCDate() === 1 ? `${monthName(date.getUTCMonth()).slice(0, 3)} 1` : date.getUTCDate()}</div>
              {evs.map((e) => (
                <div key={e.id} className={`cal-ev kind-${e.kind} ${e.flagship ? 'flagship' : ''} ${e.promotionId === world.playerPromotionId ? 'mine' : ''}`}
                  title={`${e.name}, ${formatDate(world.startDate, e.day)}`}
                  onClick={() => e.result ? go({ name: 'event', id: e.id }) : e.promotionId === world.playerPromotionId && go({ name: 'booking', id: e.id })}>
                  {onlyMine ? '' : `${world.promotions[e.promotionId].abbr} `}{e.name.replace(world.promotions[e.promotionId].abbr + ' ', '')}
                  {e.result && <span className="cal-rating">{Math.round(e.result.rating)}</span>}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <p className="muted small">When two of your shows fall on the same day, the bigger one runs: a yearly event beats a monthly special, which beats a weekly show.</p>
    </div>
  );
}
