import { useMemo, useState } from 'react';
import {
  ABOUT_ORDER, ENDINGS, END_ORDER, OPENINGS, OPEN_ORDER, Rng, SUBJECTS, beatOptions, canScript, castOf, idealMinutes, isPhysical, needsRival,
  pickBeats, segmentHeat, sideName, storyFit, tellBeats, withBeats,
  type ScheduledEvent, type SegmentBeats, type TalkSegment, type World, nightOf,
} from '../engine';
import { BeatArt, type BeatKey } from './BeatPanel';
import { Icon } from './art';
import { getLang, translate } from './i18n';

const STEPS: { key: BeatKey; title: string; ask: string }[] = [
  { key: 'open', title: 'How it starts', ask: 'How does it start?' },
  { key: 'about', title: 'What it\'s about', ask: 'What is it about?' },
  { key: 'end', title: 'How it ends', ask: 'How does it end?' },
];
const INFO = { open: OPENINGS, about: SUBJECTS, end: ENDINGS } as const;
const ORDER = { open: OPEN_ORDER, about: ABOUT_ORDER, end: END_ORDER } as const;

const own = (s: string) => (getLang() === 'es' ? translate(s) : s);

/**
 * A segment as a three-panel comic strip: how it starts, what it's about, how it ends.
 * Pick a panel to see its choices; each says how it fits these people tonight.
 */
export function SegmentBoard({ world, ev, seg, onChange, onPickSide }: {
  world: World; ev: ScheduledEvent; seg: TalkSegment; onChange: (s: TalkSegment) => void; onPickSide: (side: number) => void;
}) {
  const [step, setStep] = useState<BeatKey>('open');
  const beats = seg.beats!;
  const { a, b, savers } = castOf(seg);
  const options = useMemo(() => beatOptions(world, seg, ev.promotionId, nightOf(ev)), [world, seg, ev.promotionId, nightOf(ev)]);
  const lines = useMemo(() => new Map(tellBeats(world, seg, STEPS.map(({ key }) => ({ beat: key, id: beats[key], score: 55 })), ev.promotionId, nightOf(ev)).map((l) => [l.beat, l.text])), [world, seg, beats, ev.promotionId, nightOf(ev)]);
  const story = storyFit(world, seg, nightOf(ev));
  const missing = (key: BeatKey) => a.length > 0 && (key === 'about' ? false : Boolean((INFO[key] as Record<string, { two?: boolean }>)[beats[key]].two)) && !b.length;
  const set = (patch: Partial<SegmentBeats>) => {
    const next = { ...beats, ...patch };
    if (!ENDINGS[next.end].winner) delete next.top; else next.top ??= 0;
    onChange(withBeats(world, seg, next));
  };
  const caption = (key: BeatKey) => {
    if (missing(key)) return 'Needs somebody on the other side.';
    if (key === 'end' && beats.end === 'save' && !savers.length && a.length) return 'Pick who makes the save.';
    if (!a.length) return (INFO[key] as Record<string, { blurb: string }>)[beats[key]].blurb;
    return lines.get(key) ?? 'No speeches. The fists do the talking.';
  };
  const surprise = () => onChange(withBeats(world, seg, pickBeats(world, seg, ev.promotionId, nightOf(ev), new Rng(Math.floor(Math.random() * 2 ** 31)))));
  const [lo, hi] = idealMinutes(beats);

  return (
    <div className="board">
      <div className="board-strip">
        {STEPS.map(({ key, title }, i) => {
          const bad = missing(key) || (key === 'end' && beats.end === 'save' && !savers.length && a.length > 0);
          return (
            <button key={key} type="button" className={`beat-panel col-${i + 1} ${step === key ? 'on' : ''}`} aria-expanded={step === key} aria-controls="board-options" onClick={() => setStep(key)}>
              <BeatArt world={world} seg={seg} beat={key} />
              <span className="beat-text">
                <span className="beat-step">{title}</span>
                <strong>{(INFO[key] as Record<string, { label: string }>)[beats[key]].label}</strong>
                <span className={`beat-line ${bad ? 'missing' : ''}`} data-no-i18n>{own(caption(key))}</span>
              </span>
            </button>
          );
        })}
        <div className={`board-options for-${step}`} id="board-options">
          <div className="board-ask">
            <h3>{STEPS.find((s) => s.key === step)!.ask}</h3>
            {a.length > 0 && <button type="button" className="pill ghost board-idea" onClick={surprise} title="Fills in all three with something that fits these people tonight"><Icon name="idea" size={16} />Give me an idea</button>}
          </div>
          {a.length > 0 && !b.length && needsRival(beats) && <button type="button" className="pill primary board-add" onClick={() => onPickSide(1)}><Icon name="plus" size={16} />Add the other side</button>}
          {a.length > 0 && beats.end === 'save' && !savers.length && b.length > 0 && <button type="button" className="pill primary board-add" onClick={() => onPickSide(2)}><Icon name="plus" size={16} />Pick who makes the save</button>}
          {step === 'end' && b.length > 0 && (
            <div className="board-top" role="radiogroup" aria-label="Who comes out on top">
              {ENDINGS[beats.end].winner ? <>
                <span className="ss-field-label">{beats.end === 'save' ? 'Who is doing the beating?' : beats.end === 'betray' ? 'Who turns on the other?' : beats.end === 'last_word' ? 'Who gets the last word?' : 'Who comes out on top?'}</span>
                {[a, b].map((side, i) => (
                  <button key={i} type="button" role="radio" aria-checked={(beats.top ?? 0) === i} className={`pill ${(beats.top ?? 0) === i ? 'primary' : 'ghost'}`} data-no-i18n onClick={() => set({ top: i as 0 | 1 })}>{sideName(world, side)}</button>
                ))}
              </> : <span className="ss-field-label">Nobody comes out on top with this ending.</span>}
            </div>
          )}
          <div className="board-list" role="radiogroup" aria-label={STEPS.find((s) => s.key === step)!.ask}>
            {ORDER[step].map((id) => {
              const info = (INFO[step] as Record<string, { label: string; blurb: string }>)[id];
              const o = (options[step] as { id: string; fit: { bonus: number; why?: string }; blocked?: string }[]).find((x) => x.id === id)!;
              // The feud's memory speaks through the ending.
              const mem = step === 'end' && !o.blocked ? storyFit(world, { ...seg, beats: { ...beats, end: id as SegmentBeats['end'], top: ENDINGS[id as SegmentBeats['end']].winner ? beats.top ?? 0 : undefined } }, nightOf(ev)) : { bonus: 0, why: undefined };
              // "Nobody makes the save" is only news once the save is chosen.
              const unasked = id === 'save' && beats.end !== 'save';
              const why = a.length === 0 || o.blocked || unasked ? undefined : Math.abs(mem.bonus) > Math.abs(o.fit.bonus) ? mem : o.fit;
              const on = beats[step] === id;
              return (
                <button key={id} type="button" role="radio" aria-checked={on} className={`board-choice ${on ? 'on' : ''} ${why?.why || o.blocked ? 'has-why' : ''}`} onClick={() => set({ [step]: id } as Partial<SegmentBeats>)}>
                  <strong>{info.label}</strong>
                  <span className="small muted board-blurb">{info.blurb}</span>
                  {o.blocked ? <span className="board-why small muted">Needs somebody on the other side</span>
                    : why?.why && Math.abs(why.bonus) >= 1 && <span className={`board-why small ${why.bonus > 0 ? 'pos' : 'neg'}`}><Icon name={why.bonus > 0 ? 'check' : 'alert'} size={14} /><span data-no-i18n>{own(why.why)}</span></span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="board-after">
        <p className="small"><span className="board-after-label">Afterwards</span> <span>{ENDINGS[beats.end].effect}</span></p>
        {story.why && Math.abs(story.bonus) >= 1 && <p className="small"><span className="board-after-label">In this feud</span> <span className={story.bonus > 0 ? 'pos' : 'neg'} data-no-i18n>{own(story.why)}</span></p>}
        {(b.length > 0 || seg.feudId) && <p className="small ss-heat-row">
          <span className="board-after-label">Feud heat</span>
          {[[70, 'if it lands'], [50, 'if it\'s fine'], [25, 'if it flops']].map(([r, t]) => {
            const d = Math.round(segmentHeat(world, seg, r as number, nightOf(ev)));
            return <span key={t} className={d > 0 ? 'pos' : d < 0 ? 'neg' : 'muted'}><b>{d > 0 ? '+' : ''}{d}</b> <span>{t}</span></span>;
          })}
        </p>}
        <p className="small"><span className="board-after-label">Length</span> <span>{`Best at ${lo}-${hi} minutes.`}</span>{isPhysical(beats) && b.length > 0 && <> <span className="muted">Somebody can get hurt.</span></>}</p>
        {canScript(beats) && (
          <label className="ss-script small">
            <input type="checkbox" checked={!!seg.scripted} onChange={(e) => onChange({ ...seg, scripted: e.target.checked || undefined })} />
            <span><strong>Script it word for word.</strong> <span className="muted">Helps poor talkers sound better; great talkers lose their spark.</span></span>
          </label>
        )}
      </div>
    </div>
  );
}
