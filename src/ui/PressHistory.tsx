import { Linked } from './links';
import type { GameCtx } from './App';
import { TONES, formatDate, pressTitle } from '../engine';
import { Panel } from './components';

const STATUS = { done: 'Attended', delegated: 'Assistant', walked: 'Walked out', missed: 'Ignored', pending: 'Coming up' } as const;

/** Every conference with each question and the answer that was given, newest first. */
export function PressHistory({ world, go }: Pick<GameCtx, 'world' | 'go'>) {
  const confs = (world.press?.queue ?? []).filter((c) => c.status !== 'pending').slice().reverse();
  return (
    <Panel title="What you've said" wide>
      {confs.length === 0 && <p className="muted">No conferences yet. Your answers will be kept here.</p>}
      <ol className="press-history">
        {confs.map((c) => {
          const qs = (c.questions ?? []).filter((q) => c.answers[q.id]);
          return (
            <li key={c.id}>
              <div className="press-h-head">
                <strong>{pressTitle(world, c)}</strong>
                <span className={`tag ${c.status === 'done' ? 'ok' : c.status === 'walked' || c.status === 'missed' ? 'bad' : ''}`}>{STATUS[c.status]}</span>
                <span className="small muted">{formatDate(world.startDate, c.day, false)}</span>
                {c.eventId && world.events[c.eventId]?.result && <button className="linkish small" onClick={() => go({ name: 'event', id: c.eventId! })}>{world.events[c.eventId].name}</button>}
              </div>
              {qs.length === 0 && <p className="small muted">{c.status === 'missed' ? 'Nobody answered.' : c.status === 'walked' ? 'You left before the questions were done.' : 'No answers on record.'}</p>}
              <ul className="press-qa">
                {qs.map((q) => {
                  const a = c.answers[q.id];
                  return (
                    <li key={q.id}>
                      <p className="small muted">{q.reporter}, {q.outlet}</p>
                      <p className="press-q"><Linked text={q.text} /></p>
                      <p className="press-a">"{a.you}" <span className="small muted">{a.byAssistant ? 'Your assistant' : TONES[a.tone]?.label}</span></p>
                      {(a.result || a.reaction) && <p className="small muted">{[a.result, a.reaction].filter(Boolean).join(' ')}</p>}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
