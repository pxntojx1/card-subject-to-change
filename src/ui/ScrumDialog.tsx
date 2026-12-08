import { useEffect, useRef, useState } from 'react';
import { type ScrumQuestion, type World, answerScrum, finishScrum, scrumQuestions } from '../engine';
import { Avatar, Icon } from './art';

/** A media scrum: up to three questions from the press, one answer each. */
export function ScrumDialog({ world, onClose, onDone }: { world: World; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [questions] = useState<ScrumQuestion[]>(() => scrumQuestions(world));
  const [answers, setAnswers] = useState<Record<string, { label: string; result: string }>>({});

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const answer = (q: ScrumQuestion, id: string) => {
    if (answers[q.id]) return;
    const result = answerScrum(world, q, id);
    if (!Object.keys(answers).length) finishScrum(world);
    setAnswers((a) => ({ ...a, [q.id]: { label: q.answers.find((x) => x.id === id)!.label, result } }));
    onDone();
  };
  const done = questions.every((q) => answers[q.id]);

  return (
    <dialog ref={ref} className="seg-dialog nego scrum-dialog" aria-labelledby="scrum-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="nego-head">
        <span className="scrum-mic" aria-hidden="true"><Icon name="mic" size={26} /></span>
        <div>
          <h2 id="scrum-title">Media scrum</h2>
          <p className="small muted">Every answer gets printed. Promises get remembered.</p>
        </div>
      </div>

      {questions.length === 0 && <p className="muted">The press has nothing to ask this week.</p>}
      <ol className="scrum-list">
        {questions.map((q) => {
          const a = answers[q.id];
          const faces = q.wrestlerIds.map((id) => world.wrestlers[id]).filter(Boolean).slice(0, 3);
          return (
            <li key={q.id} className="scrum-q">
              <div className="scrum-ask">
                <span className="small scrum-reporter">{q.reporter}</span>
                <p>{faces.length > 0 && <span className="scrum-faces">{faces.map((w) => <Avatar key={w.id} w={w} size={26} />)}</span>}{q.text}</p>
              </div>
              {a ? (
                <div className="talk-turn">
                  <p className="talk-you">"{a.label}"</p>
                  {a.result && <p className="talk-fx small">{a.result}</p>}
                </div>
              ) : (
                <div className="scrum-answers">
                  {q.answers.map((x) => (
                    <button key={x.id} className="scrum-answer" onClick={() => answer(q, x.id)}>
                      <strong>{x.label}</strong>
                      <span className="small muted">{x.hint}</span>
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="nego-actions">
        <span className="spacer" />
        <button className={`pill ${done ? 'primary' : 'ghost'}`} onClick={onClose}>{done ? 'Done' : Object.keys(answers).length ? 'No more questions' : 'Not now'}</button>
      </div>
    </dialog>
  );
}
