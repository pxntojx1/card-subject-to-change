import { useEffect, useRef, useState } from 'react';
import { type PressFrequency, type World, FREQUENCY, setPressFrequency, sizeLabel } from '../engine';
import { Icon } from './art';

/** First-run tutorial: what the job is, and how often you want to face the press. */
export function Onboarding({ world, onDone }: { world: World; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [freq, setFreq] = useState<PressFrequency>(world.press?.frequency ?? 'specials');
  const me = world.promotions[world.playerPromotionId];

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  const finish = () => {
    setPressFrequency(world, freq);
    world.onboarded = true;
    onDone();
  };

  const steps = [
    {
      icon: 'trophy', title: `Welcome to ${me.name}`,
      body: (
        <>
          <p>You're the new head booker of a {sizeLabel(me.size).toLowerCase()} promotion. You decide who wrestles, who wins and who gets the spotlight.</p>
          <p>The owner sets three objectives every three months. Meet them and the company grows into bigger buildings; miss too many and you'll be looking for work. Check the <strong>Company</strong> page any time.</p>
        </>
      ),
    },
    {
      icon: 'calendar', title: 'Running shows',
      body: (
        <>
          <p><strong>Advance</strong>, at the top right, moves the calendar one day. When one of your shows comes up it takes you to the card: you book the matches, the promos and who goes over.</p>
          <p>The best shows come from feuds. Segments and angles on TV build their heat, and the match at your monthly special pays it off.</p>
          <p>The assistant can book a whole card for you. Change what you like, then run the show and watch it play out.</p>
        </>
      ),
    },
    {
      icon: 'roster', title: 'Your people',
      body: (
        <>
          <p>Wrestlers have moods, ambitions and lives outside the ring. Talk to them, keep your promises, and watch the dirt sheets: they'll tell you when something happens.</p>
          <p>The <strong>Academy</strong> is where you bring in and train new talent.</p>
        </>
      ),
    },
    {
      icon: 'mic', title: 'The press',
      body: (
        <>
          <p>Reporters want your answers. In a press conference you pick a tone (calm, confident, fiery or reserved) and what to say. Wrestlers read it, fans react, and the media remembers.</p>
          <p>How often do you want to face the press? You can change this later on the Company page. Reporters will still catch you backstage now and then for a quick question.</p>
          <div className="choice-list" role="radiogroup" aria-label="Press conferences">
            {(Object.keys(FREQUENCY) as PressFrequency[]).map((f) => (
              <button key={f} role="radio" aria-checked={freq === f} className={`choice ${freq === f ? 'on' : ''}`} onClick={() => setFreq(f)}>
                <strong>{FREQUENCY[f].label}</strong>
                <span className="small muted">{FREQUENCY[f].blurb}</span>
              </button>
            ))}
          </div>
        </>
      ),
    },
  ];
  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <dialog ref={ref} className="seg-dialog nego onboarding" aria-labelledby="ob-title" onCancel={(e) => e.preventDefault()}>
      <div className="nego-head">
        <span className="scrum-mic" aria-hidden="true"><Icon name={s.icon} size={26} /></span>
        <div>
          <h2 id="ob-title">{s.title}</h2>
          <p className="small muted">Step {step + 1} of {steps.length}</p>
        </div>
      </div>
      <div className="onboarding-body" key={step}>{s.body}</div>
      <div className="nego-actions">
        {step > 0 && <button className="pill ghost" onClick={() => setStep(step - 1)}>Back</button>}
        <span className="spacer" />
        {!last && <button className="pill ghost" onClick={() => setStep(steps.length - 1)}>Skip to the press</button>}
        <button className="pill primary" autoFocus onClick={() => (last ? finish() : setStep(step + 1))}>{last ? "Let's go" : 'Next'}</button>
      </div>
    </dialog>
  );
}
