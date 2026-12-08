import type { GameCtx } from '../App';
import { contractForTemplate, formatDate, formatMoney, upcomingEvents, popularityIn, overallRating, regionName, weekdayName } from '../../engine';
import { Panel, Score, Stars } from '../components';

export function Dashboard({ world, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const upcoming = upcomingEvents(world, me.id, 28);
  const recent = Object.values(world.events).filter((e) => e.promotionId === me.id && e.result).sort((a, b) => b.day - a.day).slice(0, 5);
  const roster = Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === me.id);
  const top = [...roster].sort((a, b) => popularityIn(b, me.homeRegion) - popularityIn(a, me.homeRegion)).slice(0, 6);
  const titles = Object.values(world.titles).filter((t) => t.promotionId === me.id);
  const payroll = roster.filter((w) => w.contract!.type === 'written').reduce((s, w) => s + w.contract!.amount, 0);

  return (
    <div className="grid">
      <Panel title="Upcoming shows">
        <table>
          <tbody>
            {upcoming.map((e) => {
              const tv = contractForTemplate(world, e.templateId);
              return (
                <tr key={e.id} className="link" onClick={() => go({ name: 'booking', id: e.id })}>
                  <td className="nowrap">{formatDate(world.startDate, e.day)}</td>
                  <td><span className={`kind kind-${e.kind}`}>{e.flagship ? 'FLAGSHIP' : e.kind === 'special' ? 'SPECIAL' : 'TV'}</span> {e.name}</td>
                  <td className="muted small">{tv ? world.networks[tv.networkId].name : e.kind === 'special' ? 'PPV / streaming' : 'Live only'}</td>
                  <td className="small">{e.card?.length ? <span className="pos">Booked</span> : <span className="warn">Book ▸</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
      <Panel title="Recent results">
        {recent.length === 0 && <p className="muted">No shows yet.</p>}
        <table>
          <tbody>
            {recent.map((e) => (
              <tr key={e.id} className="link" onClick={() => go({ name: 'event', id: e.id })}>
                <td className="nowrap">{formatDate(world.startDate, e.day, false)}</td>
                <td>{e.name}</td>
                <td><Score value={e.result!.rating} /> <Stars rating={e.result!.rating} /></td>
                <td className="small muted">{e.result!.tvRating !== undefined ? `TV ${e.result!.tvRating.toFixed(2)}` : `${e.result!.attendance.toLocaleString('en-US')} fans`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Panel title="Company">
        <dl className="kv">
          <dt>Home region</dt><dd>{regionName(me.homeRegion)}</dd>
          <dt>Size</dt><dd>{me.size}</dd>
          <dt>Popularity at home</dt><dd><Score value={me.popularity[me.homeRegion]} /></dd>
          <dt>Bank</dt><dd>{formatMoney(me.money)}</dd>
          <dt>Weekly payroll</dt><dd>{formatMoney(payroll)} <span className="muted small">(+ per-appearance fees)</span></dd>
          <dt>Roster</dt><dd>{roster.length} wrestlers</dd>
          <dt>Shows</dt><dd>{me.shows.map((s) => `${s.name} (${s.frequency === 'weekly' ? weekdayName(s.dayOfWeek) + 's' : s.frequency})`).join(' · ')}</dd>
        </dl>
      </Panel>
      <Panel title="Top stars">
        <table>
          <tbody>
            {top.map((w) => (
              <tr key={w.id}>
                <td>{w.name}</td>
                <td className="small muted">{w.alignment}</td>
                <td>OVR <Score value={overallRating(w.attrs)} /></td>
                <td>POP <Score value={popularityIn(w, me.homeRegion)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Panel title="Champions">
        <table>
          <tbody>
            {titles.map((t) => (
              <tr key={t.id}>
                <td>{t.name}</td>
                <td>{t.holderIds.map((id) => world.wrestlers[id]?.name).join(' & ') || <span className="muted">Vacant</span>}</td>
                <td className="small muted">Prestige <Score value={t.prestige} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
