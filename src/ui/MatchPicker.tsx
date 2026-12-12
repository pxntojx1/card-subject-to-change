import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FORMATS, FORMAT_ORDER, RULES, RULE_GROUPS, STAKES, STAKE_ORDER, formatOf, matchLabel, matchTypeFit, reformatMatch, retypeMatch, ruleOf, stakeProblem,
  type MatchFormat, type MatchSegment, type MatchStake, type MatchStyle, type MatchType, type RuleGroup, type World,
} from '../engine';
import { Icon } from './art';

const GROUP_LABEL: Record<RuleGroup, string> = {
  Standard: 'Standard', Rules: 'Special rules', Hardcore: 'Hardcore', Weapons: 'Weapons and objects', Cage: 'Cages', Spectacle: 'Spectacle',
};
const FORMAT_GROUPS = ['Singles', 'Teams', 'Multi-way', 'Handicap', 'Crowd'] as const;

/** A dot pattern showing who is in the match: ● vs ●● */
function FormatGlyph({ f }: { f: MatchFormat }) {
  const info = FORMATS[f];
  if (info.variable) return <span className="mf-glyph" aria-hidden="true">●●●●●</span>;
  return <span className="mf-glyph" aria-hidden="true">{info.slots.map((n) => '●'.repeat(n)).join(' · ')}</span>;
}

function riskLabel(risk: number) {
  return risk >= 2 ? 'Very high' : risk >= 1.5 ? 'High' : risk > 1.1 ? 'Raised' : risk < 1 ? 'Low' : 'Normal';
}

/** The match plan's type control: a button that opens a searchable catalogue of rules and formats. */
export function MatchTypeField({ seg, style, onChange }: { seg: MatchSegment; style: MatchStyle; onChange: (s: MatchSegment) => void }) {
  const [open, setOpen] = useState(false);
  const rule = RULES[ruleOf(seg)] ?? RULES.standard;
  return (
    <>
      <div className="ss-field">
        <span className="ss-field-label">Match type</span>
        <button type="button" className="mt-current" onClick={() => setOpen(true)} aria-haspopup="dialog">
          <span className="mt-current-name">{matchLabel(seg)}</span>
          <span className="mt-current-sub small muted">{GROUP_LABEL[rule.group]}, <FormatGlyph f={formatOf(seg)} /></span>
          <span className="mt-change small">Change</span>
        </button>
      </div>
      {open && <MatchCatalogue seg={seg} style={style} onChange={onChange} onClose={() => setOpen(false)} />}
    </>
  );
}

function MatchCatalogue({ seg, style, onChange, onClose }: { seg: MatchSegment; style: MatchStyle; onChange: (s: MatchSegment) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<RuleGroup | 'all'>('all');
  const ref = useRef<HTMLDivElement>(null);
  const current = ruleOf(seg);
  const format = formatOf(seg);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    ref.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (Object.keys(RULES) as MatchType[]).filter((k) => {
      const r = RULES[k];
      if (group !== 'all' && r.group !== group) return false;
      return !needle || r.label.toLowerCase().includes(needle) || r.blurb.toLowerCase().includes(needle);
    });
  }, [q, group]);

  // A new kind of match starts at its usual length.
  const pick = (k: MatchType) => { onChange({ ...retypeMatch(seg, k), minutes: k === current ? seg.minutes : RULES[k].minutes }); };
  const rule = RULES[current] ?? RULES.standard;

  return (
    <div className="mt-overlay" ref={ref} role="dialog" aria-label="Choose a match type" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="mt-panel">
        <header className="mt-head">
          <div>
            <h3>Match type</h3>
            <p className="small muted">{Object.keys(RULES).length} kinds of match. Pick the rules, then who is in it.</p>
          </div>
          <button className="ss-close" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
        </header>

        <div className="mt-tools">
          <input type="search" className="fsearch" placeholder="Search: cage, ladder, mask..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search match types" />
          <div className="mt-groups" role="tablist" aria-label="Kind of match">
            <button role="tab" aria-selected={group === 'all'} className={group === 'all' ? 'on' : ''} onClick={() => setGroup('all')}>All</button>
            {RULE_GROUPS.map((g) => <button key={g} role="tab" aria-selected={group === g} className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>{GROUP_LABEL[g]}</button>)}
          </div>
        </div>

        <div className="mt-body">
          <div className="mt-list" role="listbox" aria-label="Rules">
            {RULE_GROUPS.filter((g) => list.some((k) => RULES[k].group === g)).map((g) => (
              <section key={g} className="mt-section">
                {group === 'all' && <h4 className="small muted">{GROUP_LABEL[g]}</h4>}
                <div className="mt-cards">
                  {list.filter((k) => RULES[k].group === g).map((k) => {
                    const r = RULES[k];
                    const fit = matchTypeFit(style, k, r.formats.includes(format) ? format : r.formats[0]);
                    const on = current === k;
                    return (
                      <button key={k} type="button" role="option" aria-selected={on} className={`mt-card ${on ? 'on' : ''}`} onClick={() => pick(k)}>
                        <span className="mt-card-name">{r.label}</span>
                        <span className="mt-card-blurb small">{r.blurb}</span>
                        <span className="mt-card-tags small">
                          {fit >= 1 && <span className="pos">Crowd likes it</span>}
                          {fit <= -1 && <span className="neg">Crowd dislikes it</span>}
                          {r.risk >= 1.5 && <span className="warn">Injury risk: {riskLabel(r.risk).toLowerCase()}</span>}
                          {r.hardcore && <span className="muted">Not for family TV</span>}
                          {r.minMinutes && <span className="muted">{r.minMinutes}+ min</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
            {list.length === 0 && <p className="muted">No match type matches "{q}".</p>}
          </div>

          <aside className="mt-side">
            <h4>{rule.label}</h4>
            <p className="small">{rule.blurb}</p>
            <dl className="mt-facts small">
              <div><dt>Leans on</dt><dd>{rule.skill.length ? rule.skill.map((a) => a.replace(/([A-Z])/g, ' $1').toLowerCase()).join(', ') : 'all-round ability'}</dd></div>
              <div><dt>Injury risk</dt><dd>{riskLabel(rule.risk)}</dd></div>
              <div><dt>Usual length</dt><dd>{rule.minutes} min</dd></div>
            </dl>
            <h4>Who is in it</h4>
            {FORMAT_GROUPS.filter((g) => rule.formats.some((f) => FORMATS[f].group === g)).map((g) => (
              <div key={g} className="mt-formats" role="radiogroup" aria-label={g}>
                {FORMAT_ORDER.filter((f) => FORMATS[f].group === g && rule.formats.includes(f)).map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={format === f} className={`mt-format ${format === f ? 'on' : ''}`}
                    onClick={() => onChange(reformatMatch(seg, f))}>
                    <span>{FORMATS[f].label}</span><FormatGlyph f={f} />
                  </button>
                ))}
              </div>
            ))}
            <button className="pill primary mt-done" onClick={onClose}>Done</button>
          </aside>
        </div>
      </div>
    </div>
  );
}

/** What's on the line: mask, hair, career... */
export function StakesField({ world, seg, titles, onChange }: { world: World; seg: MatchSegment; titles: { id: string; name: string; retired?: boolean }[]; onChange: (patch: Partial<MatchSegment>) => void }) {
  const cur = seg.stakes;
  return (
    <div className="ss-stakes" role="radiogroup" aria-label="On the line">
      <span className="ss-field-label">On the line</span>
      <div className="ss-stake-list">
        <button type="button" role="radio" aria-checked={!cur} className={`ss-stake ${!cur ? 'on' : ''}`} onClick={() => onChange({ stakes: undefined, contenderFor: undefined })}>Nothing</button>
        {STAKE_ORDER.map((k) => {
          const why = stakeProblem(seg, k, world.wrestlers);
          return (
            <button key={k} type="button" role="radio" aria-checked={cur === k} className={`ss-stake ${cur === k ? 'on' : ''}`} disabled={Boolean(why) && cur !== k}
              title={why ?? STAKES[k].blurb} onClick={() => onChange({ stakes: k as MatchStake, ...(k === 'contender' ? {} : { contenderFor: undefined }) })}>
              {STAKES[k].label}
            </button>
          );
        })}
      </div>
      {cur && <p className="small muted">{STAKES[cur].blurb}{stakeProblem(seg, cur, world.wrestlers) ? <span className="neg"> {stakeProblem(seg, cur, world.wrestlers)}</span> : null}</p>}
      {cur === 'contender' && (
        <label className="small ss-contender">Shot at
          <select value={seg.contenderFor ?? ''} onChange={(e) => onChange({ contenderFor: e.target.value || undefined })}>
            <option value="">The fitting title</option>
            {titles.filter((t) => !t.retired).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
