import { beforeEach, describe, expect, it } from 'vitest';

import { baseWeekHistory, defaultRoutes, requestTemplates } from '../fixtures';
import { buildStops, clockAfter, currentStop, documentReminders, groupByStop, previewRequest, summarizeWeek, todaysRoutes, tripEconomics, tripMinutes, visibleRequests, waitingFeeMnt, weekdayOf } from '../logic';
import { useDriverStore } from '../store';

const [saraa, naraa, temuulen] = requestTemplates;
const wednesday0700 = new Date(2026, 11, 2, 7, 0); // 2026-12-02 is a Wednesday

describe('driver logic', () => {
  it('maps weekdays Monday=1 … Sunday=7', () => {
    expect(weekdayOf(wednesday0700)).toBe(3);
    expect(weekdayOf(new Date(2026, 11, 6))).toBe(7);
  });

  it('finds the next recurring route today and nothing on weekends', () => {
    expect(todaysRoutes(defaultRoutes, wednesday0700).next?.id).toBe('route-morning');
    expect(todaysRoutes(defaultRoutes, new Date(2026, 11, 6, 7, 0)).next).toBeNull();
  });

  it('pays the driver 800₮ per km of each rider, less 10%: 1 rider 111% → 2 riders 213% fuel coverage', () => {
    const preview = previewRequest(12, [saraa], naraa);
    // Сараа and Нараа ride 6 km each: 4,800₮ apiece, 4,320₮ of it to the driver.
    expect(preview.before.revenueMnt).toBe(4320);
    expect(preview.before.coveragePercent).toBe(111);
    expect(preview.candidateShareMnt).toBe(4320);
    expect(preview.after.revenueMnt).toBe(8640);
    expect(preview.after.coveragePercent).toBe(213);
  });

  it('charges every rider the same per km, however many share the car', () => {
    const fares = [[saraa], [saraa, naraa], [saraa, naraa, temuulen]].map((set) => tripEconomics(12, set).shares.find((share) => share.id === saraa.id)?.fareMnt);
    expect(fares).toEqual([4800, 4800, 4800]);
    expect(tripEconomics(12, [temuulen]).shares[0].fareMnt).toBe(6400);
  });

  it('applies women-only and luggage preferences', () => {
    expect(visibleRequests(requestTemplates, { womenOnlyPassengers: true, luggageOk: true }).every((r) => r.gender === 'female')).toBe(true);
    expect(visibleRequests(requestTemplates, { womenOnlyPassengers: false, luggageOk: false }).some((r) => r.luggage)).toBe(false);
  });

  it('orders stops along the route', () => {
    const stops = buildStops([naraa, saraa, temuulen]);
    expect(stops.map((stop) => `${stop.requestId}:${stop.kind}`)).toEqual([
      'req-naraa:pickup', 'req-temuulen:pickup', 'req-saraa:pickup', 'req-saraa:dropoff', 'req-temuulen:dropoff', 'req-naraa:dropoff',
    ]);
    expect(currentStop(stops)?.id).toBe('req-naraa:pickup');
  });

  it('orders stops with the sequencer: path order, each pickup before its drop-off', () => {
    const rider = (id: string, pickupAt: number, dropoffAt: number) => ({ ...saraa, id, pickupAt, dropoffAt });
    const stops = buildStops([rider('c', 0.6, 0.9), rider('a', 0.1, 0.7), rider('b', 0.3, 0.4)]);
    expect(stops.map((stop) => `${stop.requestId}:${stop.kind}`)).toEqual(['a:pickup', 'b:pickup', 'b:dropoff', 'c:pickup', 'a:dropoff', 'c:dropoff']);
    // Four riders are past the sequencer's limit: plain path order.
    const four = buildStops([rider('d', 0.5, 0.8), rider('c', 0.6, 0.9), rider('a', 0.1, 0.7), rider('b', 0.3, 0.4)]);
    expect(four.map((stop) => stop.position)).toEqual([...four.map((stop) => stop.position)].sort((x, y) => x - y));
  });

  it('charges waiting only after 3 free minutes', () => {
    expect(waitingFeeMnt(saraa, 1, 2.5)).toBe(0);
    expect(waitingFeeMnt(saraa, 1, 5.2)).toBeGreaterThan(0);
  });

  it('summarises the spec week: 30,240₮, 77% fuel coverage, 8.8 kg CO₂', () => {
    const week = summarizeWeek(baseWeekHistory);
    expect([week.trips, week.passengers, week.earningsMnt, week.fuelCostMnt, week.coveragePercent, week.co2Kg]).toEqual([10, 12, 30_240, 39_150, 77, 8.8]);
  });

  it('reminds about documents expiring within 14 days', () => {
    expect(documentReminders([{ id: 'a', title: 'A', expiresInDays: 9 }, { id: 'b', title: 'B', expiresInDays: 30 }]).map((d) => d.id)).toEqual(['a']);
  });
});

describe('driver store flow', () => {
  beforeEach(() => useDriverStore.getState().reset());
  const now = wednesday0700.getTime();

  it('receives requests only when online and respects seats', () => {
    const store = useDriverStore.getState();
    expect(store.requests).toHaveLength(0);
    store.setOnline(true, Date.now());
    expect(useDriverStore.getState().requests.filter((r) => r.status === 'pending')).toHaveLength(5);
    useDriverStore.getState().saveRoute({ ...useDriverStore.getState().routes.find((r) => r.id === useDriverStore.getState().requests[0].routeId)!, seats: 1 });
    expect(useDriverStore.getState().acceptRequest('req-saraa')).toBe(true);
    expect(useDriverStore.getState().acceptRequest('req-naraa')).toBe(false); // car full
    useDriverStore.getState().setOnline(false);
    expect(useDriverStore.getState().requests.map((r) => r.status)).toEqual(['accepted']);
  });

  it('runs a one-passenger trip with a wrong PIN, waiting fee and history entry', () => {
    const s = () => useDriverStore.getState();
    s().setOnline(true, Date.now());
    s().acceptRequest('req-saraa');
    expect(s().startTrip(now)).toBe(true);
    s().arriveAtStop('req-saraa:pickup', now);
    expect(s().verifyPickupPin('req-saraa:pickup', '0000', now)).toEqual({ ok: false, attemptsLeft: 4 });
    expect(s().verifyPickupPin('req-saraa:pickup', '4817', now + 5 * 60_000).ok).toBe(true);
    expect(s().finishTrip(now)).toBeNull(); // drop-off still pending
    s().completeDropoff('req-saraa:dropoff');
    const entry = s().finishTrip(now + 30 * 60_000);
    expect(entry?.passengers).toBe(1);
    expect(entry?.waitingFeeMnt).toBe(1000); // 2 full minutes after the free 3, no cap
    expect(entry?.earningsMnt).toBe(4320 + 900);
    expect(s().trip).toBeNull();
    expect(s().history).toHaveLength(baseWeekHistory.length + 1);
  });

  it('records a no-show without charging and skips that drop-off', () => {
    const s = () => useDriverStore.getState();
    s().setOnline(true, Date.now());
    s().acceptRequest('req-saraa');
    s().acceptRequest('req-temuulen');
    s().startTrip(now);
    s().arriveAtStop('req-saraa:pickup', now);
    s().verifyPickupPin('req-saraa:pickup', '4817', now);
    s().arriveAtStop('req-temuulen:pickup', now);
    s().markNoShow('req-temuulen:pickup');
    expect(s().trip?.stops.find((stop) => stop.id === 'req-temuulen:dropoff')?.status).toBe('skipped');
    s().completeDropoff('req-saraa:dropoff');
    const entry = s().finishTrip(now);
    expect([entry?.passengers, entry?.noShows]).toEqual([1, 1]);
    const saraaShare = entry?.earningsMnt ?? 0;
    expect(saraaShare).toBe(4320); // the fare is per km, so another rider's no-show changes nothing
  });

  it('applies a planned order to the stops still ahead and keeps the planned path', () => {
    const s = () => useDriverStore.getState();
    s().setOnline(true, Date.now());
    s().acceptRequest('req-saraa');
    s().acceptRequest('req-temuulen');
    s().startTrip(now);
    const first = s().trip?.stops[0].id as string;
    s().arriveAtStop(first, now);
    s().verifyPickupPin(first, first === 'req-saraa:pickup' ? '4817' : '7391', now);
    const path = [{ latitude: 47.9, longitude: 106.9 }, { latitude: 47.92, longitude: 106.92 }];
    s().applyPlan(['req-temuulen:dropoff', 'req-saraa:dropoff', 'req-temuulen:pickup', 'req-saraa:pickup'], path);
    const ids = s().trip?.stops.map((stop) => stop.id) ?? [];
    expect(ids[0]).toBe(first); // already served, stays first
    expect(ids).toHaveLength(4);
    expect(s().trip?.plannedPath).toEqual(path);
  });
});

describe('request expiry', () => {
  beforeEach(() => useDriverStore.getState().reset());

  it('expires unanswered requests and lets the driver wait for new ones', () => {
    const s = () => useDriverStore.getState();
    const start = Date.now();
    s().setOnline(true, start);
    s().expireRequests(start + 10 * 60_000);
    expect(s().requests.every((request) => request.status === 'expired')).toBe(true);
    expect(s().acceptRequest('req-saraa')).toBe(false);
    s().refreshRequests(Date.now());
    expect(s().requests.filter((request) => request.status === 'pending')).toHaveLength(5);
  });

  it('charges 500₮ per full waiting minute after the free 3, without a cap', () => {
    expect(waitingFeeMnt(saraa, 2, 10, 1.5)).toBe(3500);
    expect(waitingFeeMnt(saraa, 1, 3.9)).toBe(0);
  });
});

describe('nearby stops and quick offers', () => {
  beforeEach(() => useDriverStore.getState().reset());
  const s = () => useDriverStore.getState();

  it('groups waiting passengers by stop, nearest first', () => {
    const groups = groupByStop(requestTemplates);
    expect(groups.map((group) => [group.stop, group.requests.length])).toEqual([['Улаанбаатар их дэлгүүр', 2], ['Улсын их дэлгүүр', 2], ['ДЦС-3', 1]]);
  });

  it('estimates trip minutes and departure clock', () => {
    expect(tripMinutes(12, [saraa, naraa])).toBe(36);
    expect(clockAfter(new Date(2026, 11, 2, 17, 58), 5)).toBe('18:03');
  });

  it('publishes a quick offer that receives requests for that destination', () => {
    const offer = s().publishOffer({ destination: 'Зайсан', waitMinutes: 5, seats: 3 }, Date.now());
    expect(s().online).toBe(true);
    expect(offer.expiresAt - offer.createdAt).toBe(5 * 60_000);
    const pending = s().requests.filter((request) => request.status === 'pending');
    expect(pending.every((request) => request.routeId === offer.routeId)).toBe(true);
    expect(s().routes.find((route) => route.id === offer.routeId)?.to).toBe('Зайсан');
  });

  it('accepts several passengers at once up to the seat limit, then cancels', () => {
    s().publishOffer({ destination: 'Зайсан', waitMinutes: 10, seats: 2 }, Date.now());
    expect(s().acceptMany(['req-saraa', 'req-anu', 'req-naraa'])).toBe(2);
    s().cancelOffer();
    expect(s().offer).toBeNull();
    expect(s().routes.some((route) => route.oneOff)).toBe(false);
    expect(s().requests.some((request) => request.status === 'accepted' || request.status === 'pending')).toBe(false);
  });
});
