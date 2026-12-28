import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';
import { type World, teamForSide } from '../engine';
import type { Page } from './App';
import { getLang, translate } from './i18n';

/** Lets any component link to a wrestler, promotion, show, title or team without threading `go` through props. */
export const NavContext = createContext<{ world: World; go: (p: Page) => void } | null>(null);

export function useNav() {
  return useContext(NavContext);
}

function Link({ to, children, className = '' }: { to: Page; children: ReactNode; className?: string }) {
  const nav = useNav();
  if (!nav) return <>{children}</>;
  const open = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault(); nav.go(to); };
  return (
    <span role="link" tabIndex={0} className={`name-link ${className}`.trim()} onClick={open}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); nav.go(to); } }}>
      {children}
    </span>
  );
}

/** A wrestler's name that opens their profile. */
export function WLink({ id, children, className }: { id: string | undefined; children?: ReactNode; className?: string }) {
  const nav = useNav();
  const w = id ? nav?.world.wrestlers[id] : undefined;
  if (!w) return <>{children}</>;
  return <Link to={{ name: 'wrestler', id: w.id }} className={className}>{children ?? w.name}</Link>;
}

/** Several wrestlers joined with " & " (or a custom separator), each one a link. */
export function WLinks({ ids, sep = ' & ' }: { ids: string[]; sep?: string }) {
  return <>{ids.map((id, i) => <span key={id}>{i > 0 && sep}<WLink id={id} /></span>)}</>;
}

/** A promotion's name (or abbreviation) that opens its page. */
export function PLink({ id, abbr, children, className }: { id: string | undefined; abbr?: boolean; children?: ReactNode; className?: string }) {
  const nav = useNav();
  const p = id ? nav?.world.promotions[id] : undefined;
  if (!p) return <>{children}</>;
  return <Link to={{ name: 'promotion', id: p.id }} className={className}>{children ?? (abbr ? p.abbr : p.name)}</Link>;
}

/** A show's name: the results page once it has run, the booking page for the player's upcoming shows. */
export function ELink({ id, children, className }: { id: string | undefined; children?: ReactNode; className?: string }) {
  const nav = useNav();
  const e = id ? nav?.world.events[id] : undefined;
  if (!e) return <>{children}</>;
  const label = children ?? e.name;
  if (e.result || e.taped) return <Link to={{ name: 'event', id: e.id }} className={className}>{label}</Link>;
  if (e.promotionId === nav!.world.playerPromotionId) return <Link to={{ name: 'booking', id: e.id }} className={className}>{label}</Link>;
  return <>{label}</>;
}

/** A title's name: opens the championships page. */
export function TLink({ id, children, className }: { id: string | undefined; children?: ReactNode; className?: string }) {
  const nav = useNav();
  const t = id ? nav?.world.titles[id] : undefined;
  if (!t) return <>{children}</>;
  const to: Page = t.promotionId === nav!.world.playerPromotionId ? { name: 'titles' } : { name: 'promotion', id: t.promotionId };
  return <Link to={to} className={className}>{children ?? t.name}</Link>;
}

/** A tag team or faction's name: opens the teams page for the player's own, the promotion's page otherwise. */
export function TeamLink({ id, children, className }: { id: string | undefined; children?: ReactNode; className?: string }) {
  const nav = useNav();
  const t = id ? nav?.world.teams?.[id] : undefined;
  if (!t) return <>{children}</>;
  const to: Page = t.promotionId === nav!.world.playerPromotionId ? { name: 'teams' } : { name: 'promotion', id: t.promotionId };
  return <Link to={to} className={className}>{children ?? t.name}</Link>;
}

type Hit = { key: string; to: Page; exact: boolean };

const cache = new WeakMap<World, { n: number; hits: Hit[] }>();

function targets(world: World): Hit[] {
  const n = Object.keys(world.wrestlers).length + Object.keys(world.promotions).length + Object.keys(world.teams ?? {}).length;
  const c = cache.get(world);
  if (c && c.n === n) return c.hits;
  const hits: Hit[] = [];
  for (const w of Object.values(world.wrestlers)) if (w.name.length > 2) hits.push({ key: w.name.toLowerCase(), to: { name: 'wrestler', id: w.id }, exact: false });
  for (const p of Object.values(world.promotions)) {
    if (p.name.length > 2) hits.push({ key: p.name.toLowerCase(), to: { name: 'promotion', id: p.id }, exact: false });
    // Abbreviations only match as whole words in their exact case, so "ABW" never lights up inside another word.
    if (p.abbr.length > 1) hits.push({ key: p.abbr, to: { name: 'promotion', id: p.id }, exact: true });
  }
  for (const t of Object.values(world.teams ?? {})) {
    if (t.name.length > 3) hits.push({ key: t.name.toLowerCase(), to: t.promotionId === world.playerPromotionId ? { name: 'teams' } : { name: 'promotion', id: t.promotionId }, exact: false });
  }
  hits.sort((a, b) => b.key.length - a.key.length);
  cache.set(world, { n, hits });
  return hits;
}

const wordChar = /[\p{L}\p{N}]/u;

/** Plain text with every wrestler, promotion and team name in it turned into a link. Matching ignores case for names, since fans type in lowercase. */
export function linkText(world: World, text: string, go: (p: Page) => void, extra?: (id: string) => void): ReactNode[] {
  const lower = text.toLowerCase();
  const found = targets(world).filter((h) => (h.exact ? text.includes(h.key) : lower.includes(h.key)));
  if (!found.length) return [text];
  const out: ReactNode[] = [];
  let pos = 0;
  let k = 0;
  const findFrom = (h: Hit, from: number): number => {
    let at = (h.exact ? text : lower).indexOf(h.key, from);
    while (at >= 0) {
      const before = text[at - 1];
      const after = text[at + h.key.length];
      const whole = (!before || !wordChar.test(before)) && (!after || !wordChar.test(after));
      if (whole) return at;
      at = (h.exact ? text : lower).indexOf(h.key, at + 1);
    }
    return -1;
  };
  while (pos < text.length) {
    let hit: { at: number; h: Hit } | undefined;
    for (const h of found) {
      const at = findFrom(h, pos);
      if (at >= 0 && (!hit || at < hit.at || (at === hit.at && h.key.length > hit.h.key.length))) hit = { at, h };
    }
    if (!hit) { out.push(text.slice(pos)); break; }
    if (hit.at > pos) out.push(text.slice(pos, hit.at));
    const to = hit.h.to;
    const onClick = (e: MouseEvent) => {
      e.stopPropagation(); e.preventDefault();
      if (extra && to.name === 'wrestler') extra(to.id); else go(to);
    };
    out.push(<span key={k++} role="link" tabIndex={0} className="name-link" onClick={onClick}>{text.slice(hit.at, hit.at + hit.h.key.length)}</span>);
    pos = hit.at + hit.h.key.length;
  }
  return out;
}

/** Text with names linked, using the navigation context. Falls back to plain text outside the game. */
export function Linked({ text }: { text: string }) {
  const nav = useNav();
  if (!nav || !text) return <>{text}</>;
  // Splitting a sentence into links breaks it up for the page translator, so it's translated whole first.
  const own = getLang() === 'es' ? translate(text) : text;
  if (own !== text) return <span data-no-i18n>{linkText(nav.world, own, nav.go)}</span>;
  return <>{linkText(nav.world, text, nav.go)}</>;
}

/** One side of a match: the tag team's name when they are a team, otherwise each wrestler's name. */
export function SideLink({ ids, sep = ' & ' }: { ids: string[]; sep?: string }) {
  const nav = useNav();
  if (!nav) return <>{ids.map((id) => id).join(sep)}</>;
  const t = ids.length > 1 ? teamForSide(nav.world, ids) : undefined;
  if (t?.kind === 'tag') return <TeamLink id={t.id} />;
  if (!ids.length) return <>TBD</>;
  return <WLinks ids={ids} sep={sep} />;
}

/** Several sides joined with " vs ". */
export function SidesLink({ sides }: { sides: string[][] }) {
  return <>{sides.map((s, i) => <span key={i}>{i > 0 && ' vs '}<SideLink ids={s} /></span>)}</>;
}
