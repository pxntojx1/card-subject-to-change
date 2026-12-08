import { formatDate, type ScheduledEvent, type World } from '../../engine';
import { segmentLabel } from './EventPage';

interface Props { world: World; event: ScheduledEvent; onGenerate: () => void; onRun: () => void; onClose: () => void }

export function BookingPreview({ world, event, onGenerate, onRun, onClose }: Props) {
  const name = (id: string) => world.wrestlers[id]?.name ?? '?';
  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h2>Show day: {event.name}</h2>
        <div className="muted">{formatDate(world.startDate, event.day)} · {event.durationMinutes} minutes · {event.kind === 'special' ? (event.flagship ? 'Flagship special' : 'Monthly special') : 'Weekly TV'}</div>
        <p className="small muted">The full booking screen (drag & drop card builder) is the next milestone. For now the AI assistant books the card; you can re-roll it.</p>
        {event.card?.length ? (
          <ol className="preview">
            {event.card.map((s) => (
              <li key={s.id}>
                <span>{segmentLabel(world, s)}</span>
                <span className="muted small">{s.minutes} min{s.kind === 'match' && s.winner !== null ? ` · winner: ${s.sides[s.winner].map(name).join(' & ')}` : ''}{s.kind === 'match' && s.titleId ? ' · TITLE' : ''}</span>
              </li>
            ))}
          </ol>
        ) : <p>No card yet.</p>}
        <div className="row">
          <button onClick={onGenerate}>{event.card?.length ? 'Re-roll card' : 'Let the assistant book it'}</button>
          <button className="primary" disabled={!event.card?.length} onClick={onRun}>Run the show ▸</button>
          <button className="ghost" onClick={onClose}>Later</button>
        </div>
      </div>
    </div>
  );
}
