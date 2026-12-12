import { describe, expect, it } from 'vitest';
import {
  advanceDays, createGame, ensureSponsors, pitchSponsor, counterSponsor, acceptSponsorOffer, activeDeals, sponsorInterest, freeSlots,
} from '../src/engine';

describe('sponsors', () => {
  it('a pitched sponsor can be negotiated and pays every week', () => {
    const w = createGame({ seed: 5, playerPromotionId: 'p_anw' });
    w.onboarded = true;
    const sp = ensureSponsors(w);
    const keen = Object.values(sp.sponsors).filter((s) => !sponsorInterest(w, s).blocked).sort((a, b) => sponsorInterest(w, b).value - sponsorInterest(w, a).value);
    let offer;
    for (const s of keen) { offer = pitchSponsor(w, s.id).offer; if (offer) break; }
    expect(offer).toBeDefined();
    const opening = offer!.weekly;
    // Far too greedy: they walk.
    const sp2 = w.sponsorship!.offers;
    expect(counterSponsor(w, offer!.id, opening * 3).result).toBe('walked');
    expect(sp2.find((o) => o.id === offer!.id)!.status).toBe('walked');
    // A fair ask on another sponsor gets a deal, at or above their opening.
    let other;
    for (const s of keen) { if (s.id === offer!.sponsorId) continue; other = pitchSponsor(w, s.id).offer; if (other) break; }
    expect(other).toBeDefined();
    const r = counterSponsor(w, other!.id, Math.round(other!.weekly * 1.05));
    if (r.result === 'counter') acceptSponsorOffer(w, other!.id);
    expect(activeDeals(w)[0].weekly).toBeGreaterThanOrEqual(other!.weekly - 1);
    expect(activeDeals(w).length).toBe(1);
    const money = w.promotions.p_anw.money;
    advanceDays(w, 7, { autoBookPlayer: true });
    expect(w.sponsorship!.paid.length).toBeGreaterThan(0);
    expect(w.promotions.p_anw.money).not.toBe(money);
    expect(freeSlots(w)).toBeLessThan(3);
  });

  it('shows sell merch', () => {
    const w = createGame({ seed: 5, playerPromotionId: 'p_anw' });
    advanceDays(w, 14, { autoBookPlayer: true });
    const ran = Object.values(w.events).filter((e) => e.promotionId === 'p_anw' && e.result);
    expect(ran.length).toBeGreaterThan(0);
    expect(ran.every((e) => (e.result!.merch ?? 0) > 0)).toBe(true);
  });
});
