import { useEffect, useRef, useState } from 'react';
import type { GameCtx } from '../App';
import {
  type Title, DIVISION_LABEL, createTitle, formatDate, interimOf, nextPlayerShow, promotionTitles, renameTitle, retireTitle,
  titleGender, titleMatchDraft, titleRecords, unificationDraft, vacateTitle,
} from '../../engine';
import { Avatar, Icon } from '../art';
import { Bar } from '../components';

const GENDER_LABEL = { male: 'Men', female: 'Women', any: 'Anyone' } as const;
const NEW_DIVISIONS: Title['division'][] = ['world', 'secondary', 'women', 'tag', 'cruiser'];

/** Every championship: who holds it, its lineage, and creating, renaming, vacating or retiring belts. */
export function TitlesPage({ world, refresh, go }: GameCtx) {
  const me = world.promotions[world.playerPromotionId];
  const [creating, setCreating] = useState(false);
  const active = promotionTitles(world, me.id).sort((a, b) => order(a) - order(b));
  const retired = Object.values(world.titles).filter((t) => t.promotionId === me.id && t.retired && !t.interimOf);
  const next = nextPlayerShow(world);

  const book = (t: Title) => {
    if (!next) return;
    const champOut = t.holderIds.some((id) => (world.wrestlers[id]?.injuredUntil ?? -1) > world.day);
    const seg = (!champOut && unificationDraft(world, t)) || titleMatchDraft(world, t.id, champOut ? [[], []] : [t.holderIds, []]);
    go({ name: 'booking', id: next.id, fromIdea: { seg, postId: '' } });
  };

  return (
    <div className="titles-page">
      <div className="titles-head">
        <div>
          <h2>Championships</h2>
          <p className="muted">{active.length} active title{active.length === 1 ? '' : 's'}{next ? `. Next show: ${next.name}, ${formatDate(world.startDate, next.day, false)}.` : '.'}</p>
        </div>
        <button className="pill primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} /> Create a title</button>
      </div>

      <div className="title-grid">
        {active.map((t) => <TitleCard key={t.id} world={world} t={t} canBook={Boolean(next)} onBook={() => book(t)} onChange={refresh}
          onOpen={(id) => go({ name: 'wrestler', id })} />)}
      </div>

      {retired.length > 0 && (
        <section className="panel retired-titles">
          <div className="panel-head"><h3>Retired titles</h3></div>
          <ul>
            {retired.map((t) => {
              const r = titleRecords(world, t);
              return (
                <li key={t.id}>
                  <strong>{t.name}</strong>
                  <span className="small muted"> retired {t.retiredDay !== undefined ? formatDate(world.startDate, t.retiredDay, false) : ''}, {r.reigns.length} reign{r.reigns.length === 1 ? '' : 's'}{r.longest ? `, longest: ${names(world, r.longest.holderIds)} (${r.longest.days} days)` : ''}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {creating && <CreateTitleDialog world={world} onClose={() => setCreating(false)} onCreate={(o) => { createTitle(world, me.id, o); setCreating(false); refresh(); }} />}
    </div>
  );
}

const order = (t: Title) => (t.interimOf ? 0.5 : 0) + ['world', 'women', 'secondary', 'cruiser', 'tag', 'trios'].indexOf(t.division);
const names = (world: GameCtx['world'], ids: string[]) => ids.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ');

function TitleCard({ world, t, canBook, onBook, onChange, onOpen }: {
  world: GameCtx['world']; t: Title; canBook: boolean; onBook: () => void; onChange: () => void; onOpen: (id: string) => void;
}) {
  const [confirm, setConfirm] = useState<'vacate' | 'retire' | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(t.name);
  const [showAll, setShowAll] = useState(false);
  const r = titleRecords(world, t);
  const holders = t.holderIds.map((id) => world.wrestlers[id]).filter(Boolean);
  const hurt = holders.find((w) => w.injuredUntil !== undefined && w.injuredUntil > world.day);
  const interim = interimOf(world, t);
  const parent = t.interimOf ? world.titles[t.interimOf] : undefined;
  const reigns = [...r.reigns].reverse();

  return (
    <section className="panel title-card">
      <header className="title-card-head">
        {renaming ? (
          <form className="rename" onSubmit={(e) => { e.preventDefault(); renameTitle(t, name); setRenaming(false); onChange(); }}>
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Title name" autoFocus maxLength={60} />
            <button className="pill primary small-pill" type="submit" disabled={!name.trim()}>Save</button>
            <button className="pill ghost small-pill" type="button" onClick={() => { setName(t.name); setRenaming(false); }}>Cancel</button>
          </form>
        ) : (
          <h3 className="gold">{t.name}</h3>
        )}
        <p className="small muted">
          {DIVISION_LABEL[t.division]} division, {GENDER_LABEL[titleGender(world, t)].toLowerCase()} can hold it
          {parent ? `. Stands in for the ${parent.name}` : ''}
        </p>
      </header>

      <div className="title-prestige">
        <span className="small muted">Prestige</span><Bar value={t.prestige} /><span className="small">{Math.round(t.prestige)}</span>
      </div>

      {holders.length ? (
        <div className="title-champ">
          <span className="title-faces">{holders.map((w) => <button key={w.id} className="linkish" onClick={() => onOpen(w.id)} aria-label={`Open ${w.name}`}><Avatar w={w} size={52} belt /></button>)}</span>
          <div>
            <strong>{names(world, t.holderIds)}</strong>
            <div className="small muted">
              Champion for {r.current?.days ?? 0} days, {r.current?.defenses ?? 0} defense{r.current?.defenses === 1 ? '' : 's'}
            </div>
            {hurt && <div className="small neg">Injured until {formatDate(world.startDate, hurt.injuredUntil!, false)}{t.absence?.choice === 'interim' || interim ? ', with an interim champion' : ''}</div>}
          </div>
        </div>
      ) : (
        <div className="title-champ is-vacant">
          <span className="vacant-belt" aria-hidden="true"><Icon name="belt" size={26} /></span>
          <div><strong>Vacant</strong><div className="small muted">Book a match to crown {r.reigns.length ? 'a new' : 'the first'} champion.</div></div>
        </div>
      )}

      {interim && <p className="small">Interim champion: <strong>{interim.holderIds.length ? names(world, interim.holderIds) : 'not crowned yet'}</strong></p>}

      {r.reigns.length > 1 && (
        <dl className="title-records">
          <div><dt>Longest reign</dt><dd>{names(world, r.longest.holderIds)}, {r.longest.days} days</dd></div>
          <div><dt>Most defenses</dt><dd>{names(world, r.mostDefenses.holderIds)}, {r.mostDefenses.defenses}</dd></div>
        </dl>
      )}

      {reigns.length > 1 && (
        <>
          <ol className="title-lineage">
            {(showAll ? reigns : reigns.slice(0, 3)).map((h, i) => (
              <li key={`${h.wonDay}-${i}`}>
                <span>{names(world, h.holderIds)}</span>
                <span className="small muted">{formatDate(world.startDate, h.wonDay, false)}, {h.days} days, {h.defenses} def.{h.lostDay === undefined && t.holderIds.length ? ' (current)' : ''}</span>
              </li>
            ))}
          </ol>
          {reigns.length > 3 && <button className="linkish small" onClick={() => setShowAll((x) => !x)}>{showAll ? 'Show fewer' : `Show all ${reigns.length} reigns`}</button>}
        </>
      )}

      <div className="title-actions">
        {confirm ? (
          <>
            <span className="small">{confirm === 'retire' ? `Retire the ${t.name} for good?` : `Strip ${names(world, t.holderIds)} of the title?`}</span>
            <button className="pill primary small-pill" onClick={() => {
              if (confirm === 'retire') retireTitle(world, t); else vacateTitle(world, t);
              setConfirm(null); onChange();
            }}>{confirm === 'retire' ? 'Retire it' : 'Vacate it'}</button>
            <button className="pill ghost small-pill" onClick={() => setConfirm(null)}>Cancel</button>
          </>
        ) : (
          <>
            <button className="pill primary small-pill" disabled={!canBook} title={canBook ? '' : 'No show scheduled'} onClick={onBook}>
              {interim && holders.length && interim.holderIds.length && !hurt ? 'Book the unification match' : holders.length ? 'Book a title match' : 'Book a match for it'}
            </button>
            <button className="pill ghost small-pill" onClick={() => setRenaming(true)}>Rename</button>
            {holders.length > 0 && <button className="pill ghost small-pill" onClick={() => setConfirm('vacate')}>Vacate</button>}
            <button className="pill ghost small-pill" onClick={() => setConfirm('retire')}>Retire</button>
          </>
        )}
      </div>
    </section>
  );
}

function CreateTitleDialog({ world, onClose, onCreate }: {
  world: GameCtx['world']; onClose: () => void;
  onCreate: (o: { name: string; division: Title['division']; gender: 'male' | 'female' | 'any' }) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const me = world.promotions[world.playerPromotionId];
  const [division, setDivision] = useState<Title['division']>('secondary');
  const [gender, setGender] = useState<'male' | 'female' | 'any'>(me.womenOnly ? 'female' : 'any');
  const [name, setName] = useState(`${me.abbr} `);
  const taken = Object.values(world.titles).some((t) => t.promotionId === me.id && !t.retired && t.name.toLowerCase() === name.trim().toLowerCase());
  const valid = name.trim().length >= 3 && name.trim() !== me.abbr && !taken;

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);

  return (
    <dialog ref={ref} className="seg-dialog nego" aria-labelledby="new-title-h"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <form className="new-title" onSubmit={(e) => { e.preventDefault(); if (valid) onCreate({ name, division, gender }); }}>
        <h2 id="new-title-h">Create a title</h2>
        <p className="small muted">The new belt starts vacant, with less prestige than your established titles. Good title matches build it up.</p>
        <label>Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus placeholder={`${me.abbr} Television Championship`} />
        </label>
        {taken && <p className="small neg">You already have a title with that name.</p>}
        <label>Division
          <select value={division} onChange={(e) => {
            const d = e.target.value as Title['division'];
            setDivision(d);
            if (d === 'women') setGender('female');
          }}>
            {NEW_DIVISIONS.map((d) => <option key={d} value={d}>{DIVISION_LABEL[d]}</option>)}
          </select>
        </label>
        <div className="new-title-field">
          <span className="small muted">Who can hold it</span>
          <div className="segmented" role="radiogroup" aria-label="Who can hold it">
            {(['any', 'male', 'female'] as const).map((g) => (
              <button key={g} type="button" role="radio" aria-checked={gender === g} className={gender === g ? 'on' : ''}
                disabled={(me.womenOnly && g !== 'female') || (division === 'women' && g !== 'female')}
                onClick={() => setGender(g)}>{GENDER_LABEL[g]}</button>
            ))}
          </div>
        </div>
        <div className="nego-actions">
          <button className="pill primary" type="submit" disabled={!valid}>Create title</button>
          <button className="pill ghost" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
