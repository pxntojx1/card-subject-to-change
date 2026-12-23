import { MoveSelect } from '../Moves';
import { useMemo, useState, type ReactNode } from 'react';
import type { GameCtx } from '../App';
import {
  GIMMICKS, MATCH_STYLE_IDS, REGION_IDS, STABLE_SIZE, STYLE_PROFILES, TAG_SIZE, TASTE_KEYS, TASTE_LABELS,
  type Alignment, type Attributes, type ContractPolicy, type Gender, type GimmickKind, type MatchStyle, type PromotionSize, type RegionId,
  type Style, type Team, type Title, type World, type Wrestler, type WrestlerContract,
  activePromotions, addToTeam, ageOf, contractsOf, defaultTaste, disbandTeam, editorClosePromotion, editorExtend, editorFoundPromotion,
  editorRelease, editorRetire, editorSetAge, editorSetChampion, editorSign, editorUnretire, formatMoney, regionName, removeFromTeam,
  renameTitle, retireTitle, setLeader, worksFor, movesOf,
} from '../../engine';
import { Panel } from '../components';
import { Avatar } from '../art';

type Tab = 'wrestlers' | 'companies' | 'titles' | 'teams' | 'staff';
const TABS: [Tab, string][] = [['wrestlers', 'Wrestlers'], ['companies', 'Companies'], ['titles', 'Titles'], ['teams', 'Teams and factions'], ['staff', 'Staff']];
const STYLES: Style[] = ['technician', 'brawler', 'highflyer', 'powerhouse', 'allrounder', 'entertainer', 'hardcore'];
const SIZES: PromotionSize[] = ['local', 'regional', 'national', 'global'];
const GROUPS: [string, (keyof Attributes)[]][] = [
  ['In-ring', ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety']],
  ['Physical', ['stamina', 'strength', 'agility', 'toughness']],
  ['Entertainment', ['charisma', 'mic', 'acting', 'starQuality']],
];
const HIDDEN: [keyof Wrestler['hidden'], string][] = [['potential', 'Potential'], ['consistency', 'Consistency'], ['professionalism', 'Professionalism'], ['ego', 'Ego'], ['injuryProneness', 'Injury proneness']];
const attrLabel = (k: string) => (k === 'starQuality' ? 'Star quality' : k.charAt(0).toUpperCase() + k.slice(1));

/** The database editor: everything in the world, editable. */
export function EditorPage({ world, refresh, go }: GameCtx) {
  const [tab, setTab] = useState<Tab>('wrestlers');
  if (!world.godMode) {
    return (
      <div className="grid">
        <Panel title="Editor" wide>
          <p>The editor lets you change anything in the world: wrestlers, companies, titles, teams and staff. It's part of God mode.</p>
          <button className="pill primary" onClick={() => { world.godMode = true; refresh(); }}>Turn on God mode</button>
        </Panel>
      </div>
    );
  }
  return (
    <div className="editor">
      <div className="seg-toggle editor-tabs" role="tablist" aria-label="What to edit">
        {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {tab === 'wrestlers' && <WrestlerTab world={world} refresh={refresh} go={go} />}
      {tab === 'companies' && <CompanyTab world={world} refresh={refresh} />}
      {tab === 'titles' && <TitleTab world={world} refresh={refresh} />}
      {tab === 'teams' && <TeamTab world={world} refresh={refresh} />}
      {tab === 'staff' && <StaffTab world={world} refresh={refresh} />}
    </div>
  );
}

// ------------------------------------------------------------------ shared bits

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="god-field"><span className="small muted">{label}</span>{children}</label>;
}

function Slider({ label, value, min = 0, max = 100, onChange }: { label: string; value: number; min?: number; max?: number; onChange: (v: number) => void }) {
  return (
    <Field label={label}>
      <span className="god-range"><input type="range" min={min} max={max} value={Math.round(value)} onChange={(e) => onChange(Number(e.target.value))} /><strong>{Math.round(value)}</strong></span>
    </Field>
  );
}

function Num({ label, value, onChange, step = 1, min = 0 }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number }) {
  return <Field label={label}><input type="number" min={min} step={step} value={value} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(v); }} /></Field>;
}

/** A searchable list on the left, the selected item's form on the right. */
function Split<T extends { id: string }>({ items, label, sub, selected, onSelect, filters, top, children }: {
  items: T[]; label: (x: T) => string; sub?: (x: T) => string; selected?: string; onSelect: (id: string) => void;
  filters?: ReactNode; top?: ReactNode; children: ReactNode;
}) {
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (n ? items.filter((x) => label(x).toLowerCase().includes(n)) : items).slice(0, 300);
  }, [items, q, label]);
  return (
    <div className="editor-split">
      <aside className="editor-list panel">
        {top}
        <input type="search" placeholder="Search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        {filters}
        <p className="small muted">{items.length} total{shown.length < items.length ? `, ${shown.length} shown` : ''}</p>
        <ul>
          {shown.map((x) => (
            <li key={x.id}>
              <button className={x.id === selected ? 'on' : ''} aria-current={x.id === selected ? 'true' : undefined} onClick={() => onSelect(x.id)}>
                <span>{label(x)}</span>{sub && <span className="small muted">{sub(x)}</span>}
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div className="editor-form">{children}</div>
    </div>
  );
}

const promoName = (world: World, pid?: string) => (pid ? world.promotions[pid]?.abbr ?? '?' : 'Free agent');

// ------------------------------------------------------------------ wrestlers

function WrestlerTab({ world, refresh, go }: Pick<GameCtx, 'world' | 'refresh' | 'go'>) {
  const [sel, setSel] = useState<string>();
  const [company, setCompany] = useState('all');
  const all = useMemo(() => Object.values(world.wrestlers).sort((a, b) => a.name.localeCompare(b.name)), [world, world.nextId]);
  const items = all.filter((w) => company === 'all' || (company === 'free' ? !w.contract && !w.retired : company === 'retired' ? w.retired : worksFor(w, company)));
  const w = sel ? world.wrestlers[sel] : undefined;
  return (
    <Split items={items} label={(x) => x.name} sub={(x) => (x.retired ? 'Retired' : contractsOf(x).map((c) => promoName(world, c.promotionId)).join(', ') || 'Free agent')} selected={sel} onSelect={setSel}
      filters={(
        <select aria-label="Company" value={company} onChange={(e) => setCompany(e.target.value)}>
          <option value="all">Everyone</option><option value="free">Free agents</option><option value="retired">Retired</option>
          {activePromotions(world).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}>
      {w ? <WrestlerForm key={w.id} world={world} w={w} refresh={refresh} go={go} /> : <p className="muted">Pick a wrestler to edit. To create one, use God mode in General settings.</p>}
    </Split>
  );
}

function WrestlerForm({ world, w, refresh, go }: Pick<GameCtx, 'world' | 'refresh' | 'go'> & { w: Wrestler }) {
  const set = (f: () => void) => { f(); refresh(); };
  const [deal, setDeal] = useState({ promotionId: w.contract?.promotionId ?? world.playerPromotionId, type: (w.contract?.type ?? 'written') as WrestlerContract['type'], amount: w.contract?.amount ?? 500, weeks: 52, exclusive: w.contract?.exclusive ?? true });
  const weeksLeft = w.contract ? Math.max(0, Math.ceil((w.contract.endDay - world.day) / 7)) : 0;
  return (
    <>
      <Panel title={w.name} actions={<button className="linkish small" onClick={() => go({ name: 'wrestler', id: w.id })}>Open profile</button>}>
        <div className="editor-who"><Avatar w={w} size={56} /><span className="small muted">{w.retired ? 'Retired' : contractsOf(w).map((c) => `${promoName(world, c.promotionId)} until week ${Math.ceil((c.endDay - world.day) / 7)} from now`).join(', ') || 'Free agent'}</span></div>
        <div className="god-grid">
          <Field label="Ring name"><input value={w.name} onChange={(e) => set(() => { w.name = e.target.value; })} /></Field>
          <Field label="Picture link"><input value={w.photo ?? ''} placeholder="https://…" onChange={(e) => set(() => { if (e.target.value.trim()) w.photo = e.target.value.trim(); else delete w.photo; })} /></Field>
          <Field label="Gender"><select value={w.gender} onChange={(e) => set(() => { w.gender = e.target.value as Gender; })}><option value="male">Man</option><option value="female">Woman</option></select></Field>
          <Field label="From"><select value={w.nationality} onChange={(e) => set(() => { w.nationality = e.target.value as RegionId; })}>{REGION_IDS.map((r) => <option key={r} value={r}>{regionName(r)}</option>)}</select></Field>
          <Field label="Style"><select value={w.style} onChange={(e) => set(() => { w.style = e.target.value as Style; })}>{STYLES.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
          <Field label="Side"><select value={w.alignment} onChange={(e) => set(() => { w.alignment = e.target.value as Alignment; })}><option value="face">Face</option><option value="heel">Heel</option><option value="tweener">Tweener</option></select></Field>
          <Field label="Gimmick"><select value={w.gimmick?.kind ?? ''} onChange={(e) => set(() => { const k = e.target.value as GimmickKind; if (k) w.gimmick = { kind: k, since: world.day }; else delete w.gimmick; })}>
            <option value="">None</option>{(Object.keys(GIMMICKS) as GimmickKind[]).map((k) => <option key={k} value={k}>{GIMMICKS[k].label}</option>)}
          </select></Field>
          <Field label="Finisher"><input value={movesOf(world, w).finisher.name} onChange={(e) => set(() => { w.moves = { ...movesOf(world, w), finisher: { ...movesOf(world, w).finisher, name: e.target.value } }; })} /></Field>
          <Field label="Finisher move"><MoveSelect w={w} value={movesOf(world, w).finisher.move} onChange={(move) => set(() => { w.moves = { ...movesOf(world, w), finisher: { ...movesOf(world, w).finisher, move } }; })} /></Field>
          <Field label="Signature"><input value={movesOf(world, w).signature.name} onChange={(e) => set(() => { w.moves = { ...movesOf(world, w), signature: { ...movesOf(world, w).signature, name: e.target.value } }; })} /></Field>
          <Field label="Signature move"><MoveSelect w={w} value={movesOf(world, w).signature.move} onChange={(move) => set(() => { w.moves = { ...movesOf(world, w), signature: { ...movesOf(world, w).signature, move } }; })} /></Field>
          <Num label="Belief in the finisher" value={Math.round(movesOf(world, w).belief)} onChange={(v) => set(() => { w.moves = { ...movesOf(world, w), belief: Math.max(5, Math.min(100, v)) }; })} />
          <Num label="Age" value={ageOf(w, world.day)} onChange={(v) => set(() => editorSetAge(world, w, v))} min={16} />
          <label className="god-field god-check"><input type="checkbox" checked={Boolean(w.masked)} onChange={(e) => set(() => { w.masked = e.target.checked; })} /> <span className="small">Wears a mask</span></label>
        </div>
      </Panel>

      <Panel title="Contract">
        {w.retired ? <p className="small muted">Retired. Bring them back to sign them.</p> : (
          <>
            {w.contract && (
              <div className="row">
                <Num label="Weeks left on the main deal" value={weeksLeft} onChange={(v) => set(() => editorExtend(w, v, world.day))} />
                <Num label={w.contract.type === 'written' ? 'Pay per week' : 'Pay per show'} value={w.contract.amount} step={50} onChange={(v) => set(() => { w.contract!.amount = Math.max(0, Math.round(v)); })} />
              </div>
            )}
            <h4 className="sub">New deal</h4>
            <div className="god-grid">
              <Field label="Company"><select value={deal.promotionId} onChange={(e) => setDeal({ ...deal, promotionId: e.target.value })}>{activePromotions(world).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              <Field label="Type"><select value={deal.type} onChange={(e) => setDeal({ ...deal, type: e.target.value as WrestlerContract['type'] })}><option value="written">Written (weekly pay)</option><option value="per_appearance">Per appearance</option></select></Field>
              <Num label="Pay" value={deal.amount} step={50} onChange={(v) => setDeal({ ...deal, amount: v })} />
              <Num label="Weeks" value={deal.weeks} min={1} onChange={(v) => setDeal({ ...deal, weeks: v })} />
              <label className="god-field god-check"><input type="checkbox" checked={deal.exclusive} onChange={(e) => setDeal({ ...deal, exclusive: e.target.checked })} /> <span className="small">Exclusive</span></label>
            </div>
            <div className="row">
              <button className="pill primary" onClick={() => set(() => editorSign(world, w, deal))}>Sign ({formatMoney(deal.amount)} {deal.type === 'written' ? 'a week' : 'a show'})</button>
              {contractsOf(w).length > 0 && <button className="pill ghost" onClick={() => set(() => editorRelease(world, w))}>Make free agent</button>}
            </div>
            <p className="small muted">Signing here skips talks and ends every other deal.</p>
          </>
        )}
      </Panel>

      <Panel title="Skills" wide>
        <div className="editor-cols">
          {GROUPS.map(([g, keys]) => (
            <div key={g}><h4 className="sub">{g}</h4>{keys.map((k) => <Slider key={k} label={attrLabel(k)} value={w.attrs[k]} onChange={(v) => set(() => { w.attrs[k] = v; })} />)}</div>
          ))}
          <div><h4 className="sub">Hidden</h4>{HIDDEN.map(([k, t]) => <Slider key={k} label={t} value={w.hidden[k]} onChange={(v) => set(() => { w.hidden[k] = v; })} />)}</div>
        </div>
      </Panel>

      <Panel title="Popularity">
        {REGION_IDS.map((r) => <Slider key={r} label={regionName(r)} value={w.popularity[r]} onChange={(v) => set(() => { w.popularity[r] = v; })} />)}
      </Panel>

      <Panel title="Status">
        <Slider label="Morale" value={w.morale} onChange={(v) => set(() => { w.morale = v; })} />
        <Slider label="Momentum" value={w.momentum} min={-100} max={100} onChange={(v) => set(() => { w.momentum = v; })} />
        <Slider label="Condition" value={w.condition} onChange={(v) => set(() => { w.condition = v; })} />
        <div className="row">
          {(w.injuredUntil ?? -1) > world.day && <button className="pill small-pill" onClick={() => set(() => { w.injuredUntil = world.day; delete w.outReason; })}>Heal now</button>}
          {w.retired
            ? <button className="pill small-pill" onClick={() => set(() => editorUnretire(w))}>Come out of retirement</button>
            : <button className="pill ghost small-pill" onClick={() => set(() => editorRetire(world, w))}>Retire</button>}
        </div>
      </Panel>
    </>
  );
}

// ------------------------------------------------------------------ companies

function CompanyTab({ world, refresh }: Pick<GameCtx, 'world' | 'refresh'>) {
  const [sel, setSel] = useState<string>();
  const [n, setN] = useState({ name: '', abbr: '', region: 'usa' as RegionId, size: 'local' as PromotionSize });
  const [msg, setMsg] = useState<string>();
  const items = Object.values(world.promotions).sort((a, b) => Number(a.closed !== undefined) - Number(b.closed !== undefined) || a.name.localeCompare(b.name));
  const p = sel ? world.promotions[sel] : undefined;
  const set = (f: () => void) => { f(); refresh(); };
  return (
    <Split items={items} label={(x) => x.name} sub={(x) => (x.closed !== undefined ? 'Closed' : `${x.abbr}, ${x.size}`)} selected={sel} onSelect={setSel}
      top={(
        <details className="editor-new">
          <summary className="small">New company</summary>
          <div className="god-grid">
            <Field label="Name"><input value={n.name} placeholder="Random if empty" onChange={(e) => setN({ ...n, name: e.target.value })} /></Field>
            <Field label="Initials"><input value={n.abbr} maxLength={8} placeholder="Random if empty" onChange={(e) => setN({ ...n, abbr: e.target.value })} /></Field>
            <Field label="Home"><select value={n.region} onChange={(e) => setN({ ...n, region: e.target.value as RegionId })}>{REGION_IDS.map((r) => <option key={r} value={r}>{regionName(r)}</option>)}</select></Field>
            <Field label="Size"><select value={n.size} onChange={(e) => setN({ ...n, size: e.target.value as PromotionSize })}>{SIZES.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
          </div>
          <button className="pill primary small-pill" onClick={() => { const err = editorFoundPromotion(world, n); setMsg(err ?? `${n.name || 'The new company'} is open, with free agents from ${regionName(n.region)}.`); refresh(); }}>Create company</button>
          {msg && <p className="small muted">{msg}</p>}
        </details>
      )}>
      {p ? (
        <div key={p.id}>
          <Panel title={p.name}>
            {p.closed !== undefined && <p className="small neg">This company has closed.</p>}
            <div className="god-grid">
              <Field label="Name"><input value={p.name} onChange={(e) => set(() => { p.name = e.target.value; })} /></Field>
              <Field label="Initials"><input value={p.abbr} maxLength={8} onChange={(e) => set(() => { p.abbr = e.target.value; })} /></Field>
              <Field label="Size"><select value={p.size} onChange={(e) => set(() => { p.size = e.target.value as PromotionSize; })}>{SIZES.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
              <Field label="Home"><select value={p.homeRegion} onChange={(e) => set(() => { p.homeRegion = e.target.value as RegionId; })}>{REGION_IDS.map((r) => <option key={r} value={r}>{regionName(r)}</option>)}</select></Field>
              <Num label="Money" value={Math.round(p.money)} step={1000} min={-10_000_000} onChange={(v) => set(() => { p.money = v; })} />
              <Num label="Ticket price" value={p.ticketPrice} onChange={(v) => set(() => { p.ticketPrice = Math.max(1, v); })} />
              <Field label="Crowd style"><select value={p.matchStyle ?? 'workrate'} onChange={(e) => set(() => { p.matchStyle = e.target.value as MatchStyle; delete p.styleShift; })}>{MATCH_STYLE_IDS.map((k) => <option key={k} value={k}>{STYLE_PROFILES[k].label}</option>)}</select></Field>
              <Field label="Contracts"><select value={p.contractPolicy ?? ''} onChange={(e) => set(() => { if (e.target.value) p.contractPolicy = e.target.value as ContractPolicy; else delete p.contractPolicy; })}>
                <option value="">By size</option><option value="exclusive">Exclusive only</option><option value="mixed">Both</option><option value="open">Non-exclusive only</option>
              </select></Field>
              <label className="god-field god-check"><input type="checkbox" checked={Boolean(p.womenOnly)} onChange={(e) => set(() => { p.womenOnly = e.target.checked || undefined; })} /> <span className="small">Women only</span></label>
            </div>
            <Slider label="Prestige" value={p.prestige} onChange={(v) => set(() => { p.prestige = v; })} />
            {p.id !== world.playerPromotionId && p.closed === undefined && <button className="pill ghost small-pill" onClick={() => set(() => { editorClosePromotion(world, p.id); })}>Close this company</button>}
          </Panel>
          <Panel title="Popularity">
            {REGION_IDS.map((r) => <Slider key={r} label={regionName(r)} value={p.popularity[r]} onChange={(v) => set(() => { p.popularity[r] = v; })} />)}
          </Panel>
          <Panel title="What the crowd wants" actions={<button className="linkish small" onClick={() => set(() => { p.taste = defaultTaste(p); })}>Reset to style</button>}>
            {TASTE_KEYS.map((k) => <Slider key={k} label={TASTE_LABELS[k].label} value={(p.taste ?? defaultTaste(p))[k]} onChange={(v) => set(() => { p.taste = { ...(p.taste ?? defaultTaste(p)), [k]: v }; })} />)}
          </Panel>
        </div>
      ) : <p className="muted">Pick a company to edit, or create one.</p>}
    </Split>
  );
}

// ------------------------------------------------------------------ titles

function TitleTab({ world, refresh }: Pick<GameCtx, 'world' | 'refresh'>) {
  const [sel, setSel] = useState<string>();
  const items = Object.values(world.titles).filter((t) => !t.retired && world.promotions[t.promotionId]?.closed === undefined)
    .sort((a, b) => promoName(world, a.promotionId).localeCompare(promoName(world, b.promotionId)) || b.prestige - a.prestige);
  const t = sel ? world.titles[sel] : undefined;
  return (
    <Split items={items} label={(x) => x.name} sub={(x) => `${promoName(world, x.promotionId)}, ${x.holderIds.map((id) => world.wrestlers[id]?.name).join(' & ') || 'vacant'}`} selected={sel} onSelect={setSel}>
      {t ? <TitleForm key={t.id} world={world} t={t} refresh={refresh} /> : <p className="muted">Pick a title to edit.</p>}
    </Split>
  );
}

function TitleForm({ world, t, refresh }: Pick<GameCtx, 'world' | 'refresh'> & { t: Title }) {
  const slots = t.division === 'tag' ? 2 : t.division === 'trios' ? 3 : 1;
  const [holders, setHolders] = useState<string[]>(Array.from({ length: slots }, (_, i) => t.holderIds[i] ?? ''));
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, t.promotionId) && !w.retired).sort((a, b) => a.name.localeCompare(b.name));
  const set = (f: () => void) => { f(); refresh(); };
  const picked = holders.filter(Boolean);
  return (
    <Panel title={t.name}>
      <div className="god-grid">
        <Field label="Name"><input value={t.name} onChange={(e) => set(() => renameTitle(t, e.target.value))} /></Field>
        <Field label="Division"><select value={t.division} onChange={(e) => set(() => { t.division = e.target.value as Title['division']; })}>
          {(['world', 'secondary', 'women', 'cruiser', 'tag', 'trios'] as Title['division'][]).map((d) => <option key={d} value={d}>{d}</option>)}
        </select></Field>
      </div>
      <Slider label="Prestige" value={t.prestige} onChange={(v) => set(() => { t.prestige = v; })} />
      <h4 className="sub">Champions</h4>
      <div className="god-grid">
        {holders.map((h, i) => (
          <Field key={i} label={slots > 1 ? `Champion ${i + 1}` : 'Champion'}>
            <select value={h} onChange={(e) => setHolders(holders.map((x, j) => (j === i ? e.target.value : x)))}>
              <option value="">Vacant</option>{roster.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </Field>
        ))}
      </div>
      <div className="row">
        <button className="pill primary" disabled={picked.length > 0 && (picked.length !== slots || new Set(picked).size !== picked.length)} onClick={() => set(() => editorSetChampion(world, t, picked))}>{picked.length ? 'Crown them' : 'Vacate the title'}</button>
        <button className="pill ghost" onClick={() => set(() => retireTitle(world, t))}>Retire the title</button>
      </div>
      <p className="small muted">A new reign starts today, outside any show. The title's history keeps the old reigns.</p>
    </Panel>
  );
}

// ------------------------------------------------------------------ teams

function TeamTab({ world, refresh }: Pick<GameCtx, 'world' | 'refresh'>) {
  const [sel, setSel] = useState<string>();
  const items = Object.values(world.teams ?? {}).filter((t) => t.disbandedDay === undefined).sort((a, b) => a.name.localeCompare(b.name));
  const t = sel ? world.teams?.[sel] : undefined;
  return (
    <Split items={items} label={(x) => x.name} sub={(x) => `${promoName(world, x.promotionId)}, ${x.kind === 'tag' ? 'tag team' : 'faction'}`} selected={sel} onSelect={setSel}>
      {t ? <TeamForm key={t.id} world={world} t={t} refresh={refresh} /> : <p className="muted">Pick a team to edit. New teams are formed from the Teams page.</p>}
    </Split>
  );
}

function TeamForm({ world, t, refresh }: Pick<GameCtx, 'world' | 'refresh'> & { t: Team }) {
  const [add, setAdd] = useState('');
  const set = (f: () => void) => { f(); refresh(); };
  const size = t.kind === 'tag' ? TAG_SIZE : STABLE_SIZE;
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, t.promotionId) && !w.retired && !t.memberIds.includes(w.id)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Panel title={t.name}>
      <div className="god-grid">
        <Field label="Name"><input value={t.name} onChange={(e) => set(() => { t.name = e.target.value; })} /></Field>
        {t.kind === 'stable' && <Field label="Leader"><select value={t.leaderId ?? ''} onChange={(e) => set(() => setLeader(world, t, e.target.value))}>{t.memberIds.map((id) => <option key={id} value={id}>{world.wrestlers[id]?.name}</option>)}</select></Field>}
      </div>
      <Slider label="Chemistry" value={t.chemistry} onChange={(v) => set(() => { t.chemistry = v; })} />
      <h4 className="sub">Members</h4>
      <ul className="editor-members">
        {t.memberIds.map((id) => (
          <li key={id}><span>{world.wrestlers[id]?.name}</span>
            {t.memberIds.length > size.min && <button className="pill ghost small-pill" onClick={() => set(() => removeFromTeam(world, t, id))}>Remove</button>}
          </li>
        ))}
      </ul>
      {t.memberIds.length < size.max && (
        <div className="row">
          <select aria-label="Add a member" value={add} onChange={(e) => setAdd(e.target.value)}><option value="">Add a member…</option>{roster.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          <button className="pill small-pill" disabled={!add} onClick={() => set(() => { addToTeam(world, t, add); setAdd(''); })}>Add</button>
        </div>
      )}
      <button className="pill ghost small-pill" onClick={() => set(() => disbandTeam(world, t, 'Broken up in the editor.'))}>Break up</button>
    </Panel>
  );
}

// ------------------------------------------------------------------ staff

function StaffTab({ world, refresh }: Pick<GameCtx, 'world' | 'refresh'>) {
  const [sel, setSel] = useState<string>();
  const items = Object.values(world.staff ?? {}).sort((a, b) => a.name.localeCompare(b.name));
  const s = sel ? world.staff?.[sel] : undefined;
  const set = (f: () => void) => { f(); refresh(); };
  return (
    <Split items={items} label={(x) => x.name} sub={(x) => `${x.role === 'agent' ? 'Road agent' : 'Referee'}, ${promoName(world, x.promotionId)}`} selected={sel} onSelect={setSel}>
      {s ? (
        <Panel key={s.id} title={s.name}>
          <div className="god-grid">
            <Field label="Name"><input value={s.name} onChange={(e) => set(() => { s.name = e.target.value; })} /></Field>
            <Field label="Job"><select value={s.role} onChange={(e) => set(() => { s.role = e.target.value as typeof s.role; })}><option value="agent">Road agent</option><option value="referee">Referee</option></select></Field>
            <Field label="Works for"><select value={s.promotionId ?? ''} onChange={(e) => set(() => { if (e.target.value) { s.promotionId = e.target.value; s.hiredDay = world.day; } else delete s.promotionId; })}>
              <option value="">Nobody</option>{activePromotions(world).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></Field>
            <Num label="Pay per week" value={s.salary} step={50} onChange={(v) => set(() => { s.salary = Math.max(0, Math.round(v)); })} />
          </div>
          <Slider label="Skill" value={s.skill} onChange={(v) => set(() => { s.skill = v; })} />
        </Panel>
      ) : <p className="muted">Pick someone to edit.</p>}
    </Split>
  );
}
