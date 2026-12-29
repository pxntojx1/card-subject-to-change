import type { Title, World, Wrestler } from '../types';
import { dateOf } from '../calendar';
import { contractForTemplate } from '../tv';
import type { CustomDatabase } from './import';

// ---------------------------------------------------------------------------
// Turns a world back into the editable database format (data/world/*.json).
// Days become real dates, so the files read like a calendar.
// ---------------------------------------------------------------------------

const DOW = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

export function exportDatabase(world: World, name = 'Card Subject To Change'): Required<Pick<CustomDatabase, 'networks' | 'promotions' | 'wrestlers'>> & CustomDatabase {
  const iso = (day: number) => dateOf(world.startDate, day).toISOString().slice(0, 10);
  const nameOf = (id: string) => world.wrestlers[id]?.name ?? id;
  const reignNames = (h: Title['history'][number]) => {
    const n = h.holderIds.map((id, i) => world.wrestlers[id]?.name ?? h.holderNames?.[i] ?? id);
    return n.length === 1 ? n[0] : n;
  };

  const networks = Object.values(world.networks).map((n) => ({ id: n.id, name: n.name, type: n.type, reach: n.reach, prestige: n.prestige }));

  const promotions = Object.values(world.promotions).map((p) => {
    const shows = p.shows.flatMap((s) => {
      // A database holds the shows a company always runs, not one save's one-offs and tapings.
      if (s.kind === 'taping' || s.frequency === 'once') return [];
      // The file keeps a network for each show; importing it joins them into the company's deal again.
      const running = contractForTemplate(world, s.id);
      const deal = running && running.cancelledDay === undefined ? running : undefined;
      return {
        id: s.id, name: s.name, kind: s.kind, day: DOW[s.dayOfWeek], frequency: s.frequency,
        ...(s.weekOfMonth !== undefined && s.weekOfMonth !== -1 ? { weekOfMonth: s.weekOfMonth } : {}),
        ...(s.month !== undefined ? { month: s.month + 1 } : {}),
        minutes: s.durationMinutes, venue: s.venueSize,
        ...(s.flagship ? { flagship: true } : {}),
        ...(deal ? { network: deal.networkId, feePerEpisode: deal.feePerEpisode, contractStart: iso(deal.startDay), contractEnds: iso(deal.endDay) } : {}),
      };
    });
    const titles = Object.values(world.titles).filter((t) => t.promotionId === p.id).map((t: Title) => {
      const reign = t.history[t.history.length - 1];
      return {
        id: t.id, name: t.name, division: t.division,
        ...(t.holderIds.length ? { holder: t.holderIds.length === 1 ? t.holderIds[0] : t.holderIds } : {}),
        ...(t.holderIds.length && reign ? { since: iso(reign.wonDay) } : {}),
        prestige: t.prestige,
        ...(t.gender ? { gender: t.gender } : {}),
        ...(t.retired ? { retired: true } : {}),
        // The whole lineage, by name so it reads (and survives) outside this save.
        ...(t.history.length ? { history: t.history.map((h) => ({
          holder: reignNames(h), won: iso(h.wonDay), ...(h.lostDay !== undefined ? { lost: iso(h.lostDay) } : {}),
          defenses: h.defenses,
          ...(h.wonAt ? { wonAt: h.wonAt.eventName, ...(h.wonAt.beat.length ? { beat: h.wonAt.beat.map(nameOf) } : {}) } : {}),
          ...(h.endedBy ? { endedBy: h.endedBy } : {}),
          ...(h.lostAt ? { lostAt: h.lostAt.eventName } : {}),
        })) } : {}),
      };
    });
    return {
      id: p.id, name: p.name, abbr: p.abbr, size: p.size, homeRegion: p.homeRegion, matchStyle: p.matchStyle ?? 'workrate',
      ...(p.womenOnly ? { womenOnly: true } : {}),
      ...(p.contractPolicy ? { contractPolicy: p.contractPolicy } : {}),
      popularity: p.popularity, prestige: p.prestige, money: p.money, ticketPrice: p.ticketPrice, shows, titles,
    };
  });

  const wrestlers = Object.values(world.wrestlers).filter((w) => !w.retired).map((w: Wrestler) => ({
    id: w.id, name: w.name, gender: w.gender, birthDate: iso(w.birthDay), nationality: w.nationality,
    style: w.style, alignment: w.alignment, cardPosition: w.cardPosition,
    ...(w.contract ? {
      promotion: w.contract.promotionId,
      contract: { type: w.contract.type, salary: Math.round(w.contract.amount), start: iso(w.contract.startDay), ends: iso(w.contract.endDay), exclusive: w.contract.exclusive, ...(w.contract.clauses ? { clauses: w.contract.clauses } : {}) },
      ...(w.sideDeals?.length ? { sideDeals: w.sideDeals.map((d) => ({ promotion: d.promotionId, type: d.type, salary: Math.round(d.amount), ends: iso(d.endDay) })) } : {}),
    } : {}),
    ...(w.managerId && world.wrestlers[w.managerId] ? { manager: w.managerId } : {}),
    ...(w.managerOnly ? { managerOnly: true } : {}),
    ...(w.gimmick ? { gimmick: w.gimmick.kind } : {}),
    popularity: w.popularity, attrs: w.attrs, hidden: w.hidden,
    ...(w.personality ? { personality: w.personality } : {}),
    morale: Math.round(w.morale), momentum: Math.round(w.momentum),
    ...(w.photo ? { photo: w.photo } : {}),
  }));

  const teams = Object.values(world.teams ?? {}).filter((t) => t.disbandedDay === undefined).map((t) => ({
    id: t.id, name: t.name, promotion: world.promotions[t.promotionId]?.abbr ?? t.promotionId, kind: t.kind,
    members: t.memberIds.map(nameOf), ...(t.leaderId ? { leader: nameOf(t.leaderId) } : {}),
    chemistry: Math.round(t.chemistry), formed: iso(t.formedDay), wins: t.wins, losses: t.losses,
  }));

  return {
    name, startDate: iso(world.day), playerPromotion: world.playerPromotionId,
    includeDefaultNetworks: false, fillRosters: false, generateFreeAgents: 0,
    networks, promotions, wrestlers, teams,
  };
}

/** JSON that stays readable: one line per small object, lists of objects one item per line. */
export function formatJson(value: unknown): string {
  const inline = (v: unknown): string => {
    if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
    if (v && typeof v === 'object') {
      const e = Object.entries(v).filter(([, x]) => x !== undefined);
      return e.length ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
    }
    return JSON.stringify(v);
  };
  const block = (v: unknown, ind: string, depth: number): string => {
    if (Array.isArray(v) && v.some((x) => x && typeof x === 'object')) {
      return `[\n${v.map((x) => ind + '  ' + block(x, ind + '  ', depth + 1)).join(',\n')}\n${ind}]`;
    }
    if (v && typeof v === 'object' && !Array.isArray(v) && depth <= 1) {
      const e = Object.entries(v).filter(([, x]) => x !== undefined);
      return `{\n${e.map(([k, x]) => `${ind}  ${JSON.stringify(k)}: ${block(x, ind + '  ', depth + 1)}`).join(',\n')}\n${ind}}`;
    }
    return inline(v);
  };
  return block(value, '', 0) + '\n';
}
