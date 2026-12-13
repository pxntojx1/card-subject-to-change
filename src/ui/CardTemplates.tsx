import { useState } from 'react';
import {
  type CardTemplate, type ScheduledEvent, type Segment, type World,
  FORMATS, RULES, TALK_STYLES, applyTemplate, deleteTemplate, saveTemplate, templateProblem, templatesFor,
} from '../engine';
import { Icon } from './art';

/** One line per slot, so the player sees the shape before laying it out. */
function slotLabel(s: CardTemplate['slots'][number]) {
  if (s.kind !== 'match') return `${TALK_STYLES[s.style ?? s.kind]?.label ?? 'Promo'}, ${s.minutes} min`;
  const rule = s.matchType && RULES[s.matchType] && s.matchType !== 'standard' ? RULES[s.matchType].label : '';
  const fmt = s.format ? FORMATS[s.format].label : s.matchType === 'tag' ? 'Tag team' : s.matchType === 'battle_royal' ? 'Battle royal' : s.matchType === 'singles' || !s.matchType ? 'Singles' : '';
  const what = [rule, fmt].filter(Boolean).join(', ') || 'Match';
  return `${what}${s.title ? ', title' : ''}, ${s.minutes} min`;
}

const summary = (t: CardTemplate) => {
  const matches = t.slots.filter((s) => s.kind === 'match').length;
  const titles = t.slots.filter((s) => s.title).length;
  const minutes = t.slots.reduce((m, s) => m + s.minutes, 0);
  const talks = t.slots.length - matches;
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return `${n(matches, 'match', 'matches')}, ${n(talks, 'segment', 'segments')}${titles ? `, ${titles} for titles` : ''}, ${minutes} min`;
};

/** Lay out, save and pick the default template for a show. */
export function CardTemplates({ world, ev, card, onApply, refresh, onClose }: {
  world: World; ev: ScheduledEvent; card: Segment[]; onApply: (card: Segment[]) => void; refresh: () => void; onClose: () => void;
}) {
  const me = world.promotions[world.playerPromotionId];
  const show = me.shows.find((s) => s.id === ev.templateId);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const list = templatesFor(world);
  const filled = card.length > 0;

  const use = (t: CardTemplate) => { onApply(applyTemplate(world, ev, t)); setConfirm(null); onClose(); };

  return (
    <section className="panel tpl-panel" aria-label="Card templates">
      <div className="panel-head">
        <h3>Card templates</h3>
        <button className="icon-btn ss-close" aria-label="Close" onClick={onClose}><Icon name="close" size={16} /></button>
      </div>
      <p className="small muted">A template lays out the segments of a show, in order, with nobody in them yet. Fill the slots yourself, or press the assistant button and it books people into the shape you chose.</p>
      <ul className="tpl-list">
        {list.map((t) => (
          <li key={t.id}>
            <div className="tpl-row">
              <button className="linkish tpl-name" aria-expanded={peek === t.id} onClick={() => setPeek(peek === t.id ? null : t.id)}>{t.name}</button>
              <span className="small muted">{summary(t)}{show?.cardTemplateId === t.id ? ', default for this show' : ''}</span>
              <span className="spacer" />
              {confirm === t.id ? (
                <>
                  <span className="small">Replace the {card.length} segments on the card?</span>
                  <button className="pill small-pill primary" onClick={() => use(t)}>Replace</button>
                  <button className="pill small-pill ghost" onClick={() => setConfirm(null)}>Keep</button>
                </>
              ) : (
                <>
                  <button className="pill small-pill" onClick={() => (filled ? setConfirm(t.id) : use(t))}>Use</button>
                  {!t.builtIn && <button className="pill small-pill ghost" onClick={() => { deleteTemplate(world, t.id); refresh(); }}>Delete</button>}
                </>
              )}
            </div>
            {peek === t.id && <ol className="tpl-slots small">{t.slots.map((s, i) => <li key={i}>{slotLabel(s)}</li>)}</ol>}
          </li>
        ))}
      </ul>

      <div className="tpl-save">
        <label className="small" htmlFor="tpl-name">Save this card's shape as a template</label>
        <div className="row">
          <input id="tpl-name" className="fsearch" value={name} maxLength={40} placeholder={`${ev.name} layout`} onChange={(e) => { setName(e.target.value); setMsg(''); }} />
          <button className="pill" disabled={!filled} onClick={() => {
            const why = saveTemplate(world, name || `${ev.name} layout`, card);
            setMsg(why || 'Saved.');
            if (!why) { setName(''); refresh(); }
          }}>Save template</button>
        </div>
        {msg && <p className={`small ${msg === 'Saved.' ? 'pos' : 'neg'}`}>{msg}</p>}
        {!filled && <p className="small muted">{templateProblem(world, 'x', card)}</p>}
      </div>

      {show && (
        <label className="tpl-default small">
          Lay out automatically on every new {show.name} card
          <select className="fsel" value={show.cardTemplateId ?? ''} onChange={(e) => { if (e.target.value) show.cardTemplateId = e.target.value; else delete show.cardTemplateId; refresh(); }}>
            <option value="">No, start empty</option>
            {list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}
