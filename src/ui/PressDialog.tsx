import { Linked } from './links';
import { useEffect, useRef, useState } from 'react';
import {
  type PressConference, type PressTone, type World, TONES, answerPress, delegatePress, pressQuestions, pressRelationLabel,
  pressTitle, walkOutPress,
} from '../engine';
import { Avatar, Icon } from './art';

const TONE_IDS = Object.keys(TONES) as PressTone[];

/** A press conference (or a single quick question): pick a tone, then an answer. */
export function PressDialog({ world, conf, onClose, onDone }: { world: World; conf: PressConference; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [questions] = useState(() => pressQuestions(world, conf));
  const [tone, setTone] = useState<PressTone>('calm');
  const [, bump] = useState(0);
  const logEnd = useRef<HTMLLIElement>(null);

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const current = questions.find((q) => !conf.answers[q.id]);
  const answered = questions.filter((q) => conf.answers[q.id]);
  const open = conf.status === 'pending';
  const quick = conf.kind === 'quick';
  const relation = world.press?.relation ?? 50;

  useEffect(() => { logEnd.current?.scrollIntoView({ block: 'nearest' }); }, [answered.length]);

  const act = (f: () => void) => { f(); bump((n) => n + 1); onDone(); };

  return (
    <dialog ref={ref} className={`seg-dialog nego press-dialog ${quick ? 'quick' : ''}`} aria-labelledby="press-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="nego-head">
        <span className="scrum-mic" aria-hidden="true"><Icon name="mic" size={26} /></span>
        <div>
          <h2 id="press-title">{pressTitle(world, conf)}</h2>
          <p className="small muted">
            {quick ? 'A reporter catches you in the corridor.' : `${questions.length} question${questions.length === 1 ? '' : 's'}.`}
            {' '}Media relations: <strong>{pressRelationLabel(relation)}</strong>
          </p>
        </div>
      </div>

      {questions.length === 0 && <p className="muted">Nobody has anything to ask today.</p>}

      <ol className="press-log">
        {answered.map((q) => {
          const a = conf.answers[q.id];
          return (
            <li key={q.id} className="press-turn">
              <p className="press-q small"><span className="scrum-reporter">{q.reporter}, {q.outlet}:</span> <Linked text={q.text} /></p>
              <p className="talk-you">{a.byAssistant ? <span className="muted">Assistant: </span> : <span className={`tone-dot tone-${a.tone}`} title={TONES[a.tone].label} />}"{a.you}"</p>
              {a.result && <p className="talk-fx small">{a.result} <span className="muted">{a.reaction}</span></p>}
            </li>
          );
        })}
        <li ref={logEnd} aria-hidden="true" />
      </ol>

      {open && current && (
        <section className="press-current" aria-live="polite">
          <div className="scrum-ask">
            <span className="small scrum-reporter">{current.reporter}, {current.outlet}{current.hostile && <span className="tag bad tiny">Pointed</span>}</span>
            <p>
              {current.wrestlerIds.length > 0 && (
                <span className="scrum-faces">{current.wrestlerIds.slice(0, 3).map((id) => world.wrestlers[id]).filter(Boolean).map((w) => <Avatar key={w.id} w={w} size={26} />)}</span>
              )}
              <Linked text={current.text} />
            </p>
          </div>
          <div className="tone-row" role="radiogroup" aria-label="Tone">
            {TONE_IDS.map((t) => (
              <button key={t} role="radio" aria-checked={tone === t} className={`tone-chip tone-${t} ${tone === t ? 'on' : ''}`} title={TONES[t].hint} onClick={() => setTone(t)}>
                {TONES[t].label}
              </button>
            ))}
          </div>
          <p className="small muted tone-hint">{TONES[tone].hint}</p>
          <div className="scrum-answers">
            {current.answers.map((x) => (
              <button key={x.id} className="scrum-answer" onClick={() => act(() => answerPress(world, conf.id, current.id, x.id, tone))}>
                <strong>{x.label}</strong>
                <span className="small muted">{x.hint}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!open && conf.status === 'walked' && <p className="neg">You walked out. That will be in every dirt sheet tomorrow.</p>}

      <div className="nego-actions">
        {open && questions.length > 0 && (
          <>
            <button className="pill ghost" onClick={() => act(() => delegatePress(world, conf.id))}>
              {quick ? 'No comment' : answered.length ? 'Assistant takes the rest' : 'Send my assistant'}
            </button>
            {!quick && <button className="pill ghost danger" onClick={() => act(() => walkOutPress(world, conf.id))}>Walk out</button>}
          </>
        )}
        <span className="spacer" />
        <button className={`pill ${open ? 'ghost' : 'primary'}`} onClick={onClose}>{open && questions.length ? 'Later' : 'Done'}</button>
      </div>
    </dialog>
  );
}
