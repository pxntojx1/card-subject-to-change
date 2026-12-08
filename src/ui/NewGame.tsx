import { useState } from 'react';
import { DEFAULT_PROMOTIONS, MATCH_STYLES, formatMoney, importDatabase, regionName, type MatchStyle, type World } from '../engine';

interface Props {
  onBack: () => void;
  onStart: (w: World) => void;
  createDefault: (seed: number, promotionId: string, matchStyle: MatchStyle) => World;
  startImported: (w: World) => World;
}

export function NewGame({ onBack, onStart, createDefault, startImported }: Props) {
  const [choice, setChoice] = useState('p_stw');
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const houseStyle = (id: string): MatchStyle => DEFAULT_PROMOTIONS.find((p) => p.id === id)?.style ?? 'workrate';
  const [style, setStyle] = useState<MatchStyle>(houseStyle('p_stw'));
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  const onFile = async (file: File) => {
    setErrors([]);
    setWarnings([]);
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch (e) {
      setErrors([`Not valid JSON: ${(e as Error).message}`]);
      return;
    }
    const res = importDatabase(json, seed);
    setWarnings(res.warnings);
    if (res.errors.length || !res.world) { setErrors(res.errors); return; }
    res.world.promotions[res.world.playerPromotionId].matchStyle = style;
    res.world.settings = { matchStyle: style };
    onStart(startImported(res.world));
  };

  return (
    <div className="newgame">
      <button className="pill ghost" onClick={onBack}>Back</button>
      <h1>New save</h1>
      <p className="muted">Pick the promotion you will run.</p>
      <div className="promo-grid">
        {DEFAULT_PROMOTIONS.map((p) => (
          <button key={p.id} className={`promo-card ${choice === p.id ? 'selected' : ''}`} onClick={() => { setChoice(p.id); setStyle(houseStyle(p.id)); }}>
            <div className="promo-abbr">{p.abbr}</div>
            <div className="promo-name">{p.name}</div>
            <div className="muted small">{p.size}, {regionName(p.home)}</div>
            <div className="small">Popularity {p.homePop}, {formatMoney(p.money)}</div>
            <div className="small muted">{p.style === 'workrate' ? 'Workrate crowd' : 'Entertainment crowd'}</div>
            <div className="small muted">Difficulty: {p.size === 'global' ? 'Sandbox' : p.size === 'national' ? 'Normal' : p.size === 'regional' ? 'Hard' : 'Very hard'}</div>
          </button>
        ))}
      </div>
      <div className="row">
        <label title="Same seed, same wrestlers, same results">World seed <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></label>
        <label title="How your crowds judge a match. Every other promotion keeps its own house style.">Your match ratings <select value={style} onChange={(e) => setStyle(e.target.value as MatchStyle)}>
          {Object.entries(MATCH_STYLES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select></label>
        <button className="primary" onClick={() => onStart(createDefault(seed, choice, style))}>Start new game</button>
      </div>
      <div className="panel">
        <h3>Or load a custom database</h3>
        <p className="muted small">A JSON file describing promotions, wrestlers, shows and TV networks. Anything missing is generated. See <code>docs/custom-database.md</code> and <code>examples/custom-database.json</code>.</p>
        <input type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        {errors.length > 0 && <ul className="errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        {warnings.length > 0 && <ul className="warnings">{warnings.map((e) => <li key={e}>{e}</li>)}</ul>}
      </div>
    </div>
  );
}
