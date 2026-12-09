import { useState } from 'react';
import { download } from './storage';
import { MATCH_STYLE_IDS, defaultDatabase, defaultPromotions, formatJson, ROSTER_SEED, STYLE_PROFILES, formatMoney, importDatabase, regionName, readXlsx, writeXlsx, databaseToSheets, sheetsToDatabase, type MatchStyle, type World } from '../engine';

interface Props {
  onBack: () => void;
  onStart: (w: World) => void;
  createDefault: (seed: number, promotionId: string, matchStyle: MatchStyle) => World;
  startImported: (w: World) => World;
}

const PROMOTIONS = defaultPromotions();

export function NewGame({ onBack, onStart, createDefault, startImported }: Props) {
  const [choice, setChoice] = useState('p_anw');
  // Luck of this save; the roster itself is always the same.
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const houseStyle = (id: string): MatchStyle => PROMOTIONS.find((p) => p.id === id)?.matchStyle ?? 'workrate';
  const [style, setStyle] = useState<MatchStyle>(houseStyle('p_anw'));
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  const onFile = async (file: File) => {
    setErrors([]);
    setWarnings([]);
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
    const res = importDatabase(json, ROSTER_SEED);
    setWarnings([...sheetWarnings, ...res.warnings]);
    if (res.errors.length || !res.world) { setErrors(res.errors); return; }
    res.world.promotions[res.world.playerPromotionId].matchStyle = style;
    res.world.settings = { matchStyle: style, stylesVersion: 2 };
    res.world.rosterSeed = ROSTER_SEED;
    res.world.seed = seed;
    res.world.rngState = seed;
    onStart(startImported(res.world));
  };

  return (
    <div className="newgame">
      <button className="pill ghost" onClick={onBack}>Back</button>
      <h1>New save</h1>
      <p className="muted">Pick the promotion you will run.</p>
      <div className="promo-grid">
        {PROMOTIONS.map((p) => (
          <button key={p.id} className={`promo-card ${choice === p.id ? 'selected' : ''}`} onClick={() => { setChoice(p.id); setStyle(houseStyle(p.id)); }}>
            <div className="promo-abbr">{p.abbr}</div>
            <div className="promo-name">{p.name}</div>
            <div className="muted small">{p.size}, {regionName(p.homeRegion)}</div>
            <div className="small">Popularity {p.homePop}, {formatMoney(p.money)}</div>
            <div className="small muted">{STYLE_PROFILES[p.matchStyle].label} crowd</div>
            <div className="small muted">Difficulty: {p.size === 'global' ? 'Sandbox' : p.size === 'national' ? 'Normal' : p.size === 'regional' ? 'Hard' : 'Very hard'}</div>
          </button>
        ))}
      </div>
      <div className="row">
        <label title="How your crowds judge a match. Every other promotion keeps its own house style.">Your match ratings <select value={style} onChange={(e) => setStyle(e.target.value as MatchStyle)}>
          {MATCH_STYLE_IDS.map((k) => <option key={k} value={k}>{STYLE_PROFILES[k].label}{k === houseStyle(choice) ? ' (house style)' : ''}</option>)}
        </select></label>
        <button className="primary" onClick={() => onStart(createDefault(seed, choice, style))}>Start new game</button>
      </div>
      <p className="muted small style-blurb">{STYLE_PROFILES[style].blurb}</p>
      <div className="panel">
        <h3>Or load a custom database</h3>
        <p className="muted small">A spreadsheet (.xlsx) or a JSON file describing promotions, wrestlers, shows and TV networks. To edit the built-in world, download it as a spreadsheet, open it in Google Sheets or Excel, change what you like, and load it back here as .xlsx. The Help tab explains every column. Anything missing is generated. Add <code>"extends": "default"</code> to change the built-in world instead of replacing it. See <code>docs/custom-database.md</code> and <code>examples/custom-database.json</code>.</p>
        <div className="row">
          <input type="file" accept="application/json,.json,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          <button className="pill ghost" onClick={() => download('card-subject-to-change-world.xlsx', writeXlsx(databaseToSheets(defaultDatabase())))}>Download as a spreadsheet</button>
          <button className="pill ghost" onClick={() => download('card-subject-to-change-world.json', formatJson(defaultDatabase()))}>Download as JSON</button>
        </div>
        {errors.length > 0 && <ul className="errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        {warnings.length > 0 && <ul className="warnings">{warnings.map((e) => <li key={e}>{e}</li>)}</ul>}
      </div>
    </div>
  );
}
