import { useState } from 'react';
import { download } from './storage';
import { TewPicker, readMdb } from './TewPicker';
import { CreatePromotion, PromotionGrid, type PickablePromotion } from './PromotionPicker';
import type { TewTables } from '../engine';
import { getLang, keepNames } from './i18n';
import { defaultDatabase, defaultPromotions, formatJson, ROSTER_SEED, STYLE_PROFILES, importDatabase, weeklyShows, withOwnPromotion, readXlsx, writeXlsx, databaseToSheets, sheetsToDatabase, type MatchStyle, type OwnPromotion, type World } from '../engine';

interface Props {
  onBack: () => void;
  onStart: (w: World) => void;
  createDefault: (seed: number, promotionId: string, matchStyle: MatchStyle) => World;
  startImported: (w: World) => World;
}

/** One hour of show a week, a roster that can carry it and money to make mistakes with. */
const STARTER = 'p_ror';
const PROMOTIONS = defaultPromotions().sort((a, b) => Number(b.id === STARTER) - Number(a.id === STARTER));

/** The promotions of a database the player loaded, for the picker. */
function pickable(w: World): PickablePromotion[] {
  const roster: Record<string, number> = {};
  for (const x of Object.values(w.wrestlers)) if (x.contract) roster[x.contract.promotionId] = (roster[x.contract.promotionId] ?? 0) + 1;
  const order = { global: 0, national: 1, regional: 2, local: 3 };
  return Object.values(w.promotions)
    .map((p) => ({
      id: p.id, name: p.name, abbr: p.abbr, size: p.size, homeRegion: p.homeRegion, homePop: Math.round(p.popularity[p.homeRegion] ?? 0),
      money: p.money, matchStyle: p.matchStyle ?? 'workrate', roster: roster[p.id] ?? 0, womenOnly: p.womenOnly,
      weekly: weeklyShows(p.shows.map((s) => ({ frequency: s.frequency, minutes: s.durationMinutes }))),
    }))
    .sort((a, b) => order[a.size] - order[b.size] || b.homePop - a.homePop);
}

interface Loaded { db: Record<string, unknown>; name: string; promotions: PickablePromotion[]; warnings: string[] }

export function NewGame({ onBack, onStart, createDefault, startImported }: Props) {
  const [choice, setChoice] = useState(STARTER);
  // Luck of this save; the roster itself is always the same.
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [tew, setTew] = useState<{ get: TewTables; title: string } | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState('');
  const list: PickablePromotion[] = loaded?.promotions ?? PROMOTIONS;
  if (getLang() === 'es') keepNames(list.flatMap((p) => [p.name, p.abbr]));
  const houseStyle = (id: string): MatchStyle => list.find((p) => p.id === id)?.matchStyle ?? 'workrate';
  const choose = (id: string) => setChoice(id);

  /** Build the world and start. Every promotion keeps its own house style; the player can change theirs later from Company. */
  const startFromDb = (json: unknown, extra: string[] = [], glory = false) => {
    const res = importDatabase(json, ROSTER_SEED);
    setWarnings([...extra, ...res.warnings]);
    if (res.errors.length || !res.world) { setErrors(res.errors); return; }
    const mine = res.world.promotions[res.world.playerPromotionId];
    const ms = mine.matchStyle ?? 'workrate';
    mine.matchStyle = ms;
    res.world.settings = { matchStyle: ms, stylesVersion: 2 };
    res.world.rosterSeed = ROSTER_SEED;
    res.world.seed = seed;
    res.world.rngState = seed;
    const started = startImported(res.world);
    if (glory && started.board) started.board.selfOwned = true;
    onStart(started);
  };

  /** Read a database's promotions so the player can pick one, without starting yet. */
  const preview = (db: Record<string, unknown>, name: string, extra: string[] = []) => {
    setLoading('Reading the promotions…');
    // Let the message paint before the import blocks the page.
    setTimeout(() => {
      const res = importDatabase(db, ROSTER_SEED);
      setLoading('');
      if (res.errors.length || !res.world) { setErrors(res.errors); setWarnings(extra); return; }
      const promotions = pickable(res.world);
      setLoaded({ db, name, promotions, warnings: [...extra, ...res.warnings] });
      setTew(null);
      setWarnings([]);
      // Nothing is picked for the player: they choose.
      setChoice('');
      window.scrollTo({ top: 0 });
    }, 20);
  };

  const onFile = async (file: File) => {
    setErrors([]);
    setWarnings([]);
    if (/\.(mdb|accdb)$/i.test(file.name)) {
      setLoading('Reading the database…');
      try {
        setTew(await readMdb(file));
      } catch (e) {
        setErrors([`Could not read the database: ${(e as Error).message}`]);
      } finally {
        setLoading('');
      }
      return;
    }
    let json: unknown;
    let sheetWarnings: string[] = [];
    if (/\.xlsx$/i.test(file.name)) {
      try {
        const r = sheetsToDatabase(await readXlsx(new Uint8Array(await file.arrayBuffer())));
        json = r.db;
        sheetWarnings = r.warnings;
      } catch (e) {
        setErrors([`Could not read the spreadsheet: ${(e as Error).message} Save it as .xlsx (in Google Sheets: File > Download > Microsoft Excel).`]);
        return;
      }
    } else {
      try {
        json = JSON.parse(await file.text());
      } catch (e) {
        setErrors([`Not valid JSON: ${(e as Error).message}`]);
        return;
      }
    }
    if (!json || typeof json !== 'object' || Array.isArray(json)) { setErrors(['The file has to describe a database: an object with "promotions" and "wrestlers".']); return; }
    const name = typeof (json as { name?: unknown }).name === 'string' ? (json as { name: string }).name : file.name;
    preview(json as Record<string, unknown>, name, sheetWarnings);
  };

  const create = (own: OwnPromotion) => {
    if (loaded) startFromDb(withOwnPromotion(loaded.db, own), loaded.warnings, own.glory);
    else startFromDb(withOwnPromotion({ extends: 'default' }, own), [], own.glory);
  };
  const start = () => {
    if (loaded) startFromDb({ ...loaded.db, playerPromotion: choice }, loaded.warnings);
    else onStart(createDefault(seed, choice, houseStyle(choice)));
  };
  const back = () => { setLoaded(null); setErrors([]); setWarnings([]); choose(STARTER); };

  return (
    <div className="newgame">
      <button className="pill ghost" onClick={loaded ? back : onBack}>Back</button>
      <h1>New save</h1>
      <p className="muted">{loaded ? <>Pick the promotion you will run in <b>{loaded.name}</b>, or create your own.</> : 'Pick the promotion you will run, or create your own.'}</p>
      <PromotionGrid promotions={list} chosen={choice} onChoose={choose} starter={loaded ? undefined : STARTER} />
      {choice === 'new' ? (
        <CreatePromotion taken={list} onCreate={create} />
      ) : !choice ? null : (
        <div className="newgame-start">
          <div className="newgame-pick">
            <strong data-no-i18n>{list.find((p) => p.id === choice)?.name}</strong>
            <span className="muted small style-blurb">{STYLE_PROFILES[houseStyle(choice)].label} crowd: {STYLE_PROFILES[houseStyle(choice)].blurb}</span>
          </div>
          <button className="pill primary" onClick={start}>Start new game</button>
        </div>
      )}
      {loaded && errors.length > 0 && <ul className="errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {loaded && loaded.warnings.length > 0 && (
        <details className="small muted"><summary>{loaded.warnings.length} notes about this database</summary>
          <ul className="warnings">{loaded.warnings.map((e) => <li key={e}>{e}</li>)}</ul>
        </details>
      )}
      {!loaded && (
      <div className="panel">
        <h3>Or load a custom database</h3>
        <p className="muted small">A Total Extreme Wrestling database (.mdb), a spreadsheet (.xlsx) or a JSON file. After loading it you pick the promotion you run, or create your own. From a TEW database you first pick which companies come in. A spreadsheet or JSON file describes promotions, wrestlers, shows and TV networks. To edit the built-in world, download it as a spreadsheet, open it in Google Sheets or Excel, change what you like, and load it back here as .xlsx. The Help tab explains every column. Anything missing is generated. Add <code>"extends": "default"</code> to change the built-in world instead of replacing it. See <code>docs/custom-database.md</code> and <code>examples/custom-database.json</code>.</p>
        {tew ? <TewPicker get={tew.get} title={tew.title} onCancel={() => setTew(null)} onNext={(db) => preview(db, tew.title)} /> : (
        <div className="row">
          <input type="file" accept="application/json,.json,.xlsx,.mdb,.accdb,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          <button className="pill ghost" onClick={() => download('card-subject-to-change-world.xlsx', writeXlsx(databaseToSheets(defaultDatabase())))}>Download as a spreadsheet</button>
          <button className="pill ghost" onClick={() => download('card-subject-to-change-world.json', formatJson(defaultDatabase()))}>Download as JSON</button>
        </div>
        )}
        {loading && <p className="small muted">{loading}</p>}
        {errors.length > 0 && <ul className="errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        {warnings.length > 0 && <ul className="warnings">{warnings.map((e) => <li key={e}>{e}</li>)}</ul>}
      </div>
      )}
    </div>
  );
}
