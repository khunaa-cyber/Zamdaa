import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DriverMap, MapPill, type MapStop } from '@/components/driver/DriverMap';
import { Card, DriverScreen, LimeButton, Sheet, Tag, driverText, formatClock, mnt, useNow } from '@/components/driver/DriverUi';
import { driverStartGeo, driverStartXY } from '@/features/driver/fixtures';
import { acceptRequests, declineRequests } from '@/features/driver/actions';
import { tripEconomics } from '@/features/driver/logic';
import { useDriverStore, type DriverRequest } from '@/features/driver/store';
import { showNotice } from '@/features/ui/dialogs';
import { driverColors as c } from '@/theme/tokens';

const short = (place: string) => place.split(' — ')[0];

export default function DriverRequestsScreen() {
  const now = useNow(1000);
  const online = useDriverStore((state) => state.online);
  const setOnline = useDriverStore((state) => state.setOnline);
  const requests = useDriverStore((state) => state.requests);
  const routes = useDriverStore((state) => state.routes);
  const offer = useDriverStore((state) => state.offer);
  const trip = useDriverStore((state) => state.trip);
  const expireRequests = useDriverStore((state) => state.expireRequests);
  const refreshRequests = useDriverStore((state) => state.refreshRequests);
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (requests.some((request) => request.status === 'pending' && request.expiresAt <= now)) expireRequests(now);
  }, [now, requests, expireRequests]);

  const pending = requests.filter((request) => request.status === 'pending').sort((a, b) => a.pickupAt - b.pickupAt);
  const accepted = requests.filter((request) => request.status === 'accepted').sort((a, b) => a.pickupAt - b.pickupAt);
  const chosen = pending.filter((request) => selected.includes(request.id));
  const expiredCount = requests.filter((request) => request.status === 'expired').length;
  const route = routes.find((item) => item.id === (offer?.routeId ?? pending[0]?.routeId ?? accepted[0]?.routeId));
  const seats = route?.seats ?? 3;
  const used = accepted.length + chosen.length;
  const routeKm = route?.routeKm ?? 12;
  const before = tripEconomics(routeKm, accepted);
  const after = tripEconomics(routeKm, [...accepted, ...chosen]);
  const fareOf = (request: DriverRequest) => tripEconomics(routeKm, [...accepted, ...chosen.filter((item) => item.id !== request.id), request]).shares.find((share) => share.id === request.id)?.fareMnt ?? 0;

  const mapStops: MapStop[] = [...accepted, ...pending]
    .filter((request, index, all) => all.findIndex((item) => item.pickup === request.pickup) === index)
    .map((request) => {
      const atStop = [...accepted, ...pending].filter((item) => item.pickup === request.pickup);
      const picked = atStop.some((item) => item.status === 'accepted' || selected.includes(item.id));
      return { id: request.pickup, label: request.pickup, x: request.pickupXY.x, y: request.pickupXY.y, tone: picked ? 'pickup' : 'stop', badge: String(atStop.length) };
    });
  const routePoints = [driverStartXY, ...[...accepted, ...chosen].sort((a, b) => a.pickupAt - b.pickupAt).map((request) => request.pickupXY)];
  const startGeo = route?.remote?.origin ?? driverStartGeo;
  const riding = [...accepted, ...chosen];
  const byPickup = [...riding].sort((a, b) => a.pickupAt - b.pickupAt);
  const byDropoff = [...riding].sort((a, b) => a.dropoffAt - b.dropoffAt);
  const geoRoute = [startGeo, ...byPickup.map((request) => request.pickupGeo), ...byDropoff.map((request) => request.dropoffGeo)];
  const dropoffStops = byDropoff
    .filter((request, index, all) => all.findIndex((item) => item.dropoff === request.dropoff) === index)
    .map((request) => ({ id: `drop:${request.dropoff}`, label: `Буух: ${request.dropoff}`, tone: 'dropoff' as const, location: request.dropoffGeo }));
  const geo = {
    stops: [
      ...mapStops.map((stop) => ({ id: stop.id, label: `Авах: ${stop.label}`, tone: stop.tone, badge: stop.badge, location: [...accepted, ...pending].find((request) => request.pickup === stop.id)?.pickupGeo ?? startGeo })),
      ...dropoffStops,
    ],
    car: startGeo,
    route: geoRoute.length > 1 ? geoRoute : [],
  };

  function toggle(request: DriverRequest) {
    setSelected((current) => {
      if (current.includes(request.id)) return current.filter((id) => id !== request.id);
      if (accepted.length + current.length >= seats) {
        void showNotice('Суудал дүүрсэн', `Танд ${seats} суудал байна. Өөр зорчигч сонгохын тулд нэгийг нь болиулна уу.`);
        return current;
      }
      return [...current, request.id];
    });
  }

  async function takeSelected() {
    const count = await acceptRequests(chosen.map((request) => request.id));
    setSelected([]);
    if (count < chosen.length) void showNotice('Зарим хүсэлт хүчингүй боллоо', 'Хугацаа нь дууссан хүсэлтийг авах боломжгүй.');
    if (count > 0) router.replace('/driver/trip');
  }

  function declineSelected() {
    void declineRequests(chosen.map((request) => request.id));
    setSelected([]);
  }

  const footer = trip ? null : chosen.length > 0 ? (
    <View style={styles.footerRow}>
      <LimeButton title="Татгалзах" tone="outline" style={styles.declineButton} accessibilityLabel="Сонгосон хүсэлтээс татгалзах" onPress={declineSelected} />
      <LimeButton icon="👥" title={`${chosen.length} зорчигч авч явах`} style={styles.grow} onPress={() => void takeSelected()} />
    </View>
  ) : accepted.length > 0 ? (
    <LimeButton icon="➤" title={`Идэвхтэй санал руу · ${accepted.length}/${seats}`} tone="ink" onPress={() => router.replace('/driver/trip')} />
  ) : null;

  return (
    <DriverScreen footer={footer}>
      <DriverMap height={280} stops={mapStops} car={driverStartXY} route={routePoints.length > 1 ? routePoints : []} geo={geo} accessibilityLabel="Хүсэлт ирсэн буудлууд">
        <View style={styles.topRow}>
          <View style={styles.pill}><View style={[styles.dot, online && styles.dotOn]} /><Text style={[styles.pillText, online && styles.onlineText]}>{online ? 'Онлайн' : 'Офлайн'}</Text></View>
          <View style={styles.pill}><Text style={styles.earn}>↑ {mnt(after.revenueMnt)}</Text></View>
        </View>
        <MapPill label={`${used}/${seats} суудал`} style={styles.seatPill} />
      </DriverMap>

      <Sheet>
        {trip ? (
          <Card tone="muted">
            <Text style={driverText.h2}>Аялал явагдаж байна</Text>
            <Text style={driverText.small}>Аялал дуусмагц дараагийн хүсэлтүүд энд ирнэ.</Text>
            <LimeButton title="Аялал руу буцах" onPress={() => router.replace('/driver/trip')} />
          </Card>
        ) : null}

        {!trip && !online && accepted.length === 0 ? (
          <Card tone="muted">
            <Text style={driverText.h2}>Та офлайн байна</Text>
            <Text style={driverText.small}>Онлайн болсны дараа таны чиглэлийн зорчигчдын хүсэлт энд харагдана.</Text>
            <LimeButton title="Онлайн болох" onPress={() => setOnline(true)} />
          </Card>
        ) : null}

        {!trip && (online || accepted.length > 0) ? (
          <>
            <View style={styles.head}>
              <View style={styles.grow}>
                <Text style={driverText.h2}>{route ? `${short(route.from)}  →  ${short(route.to)}` : 'Хүсэлтүүд'}</Text>
                <Text style={driverText.small}>Хүссэн зорчигчоо сонгоод “Авах”-г дараарай</Text>
              </View>
              <Tag tone="success" label={`👥 ${pending.length} хүн`} />
            </View>

            {accepted.map((request) => (
              <Card key={request.id} style={styles.acceptedCard}>
                <View style={styles.rowBetween}>
                  <Text style={[driverText.h3, styles.grow]} numberOfLines={2}>{request.pickup}  →  {request.dropoff}</Text>
                  <Text style={driverText.price}>{mnt(fareOf(request))}</Text>
                </View>
                <View style={styles.inner}>
                  <View style={[styles.check, styles.checkOn]}><Text style={styles.checkMark}>✓</Text></View>
                  <Tag tone="success" label="Авахаар болсон" />
                  <Text style={[driverText.body, driverText.bold]}>{request.passengerName}</Text>
                </View>
              </Card>
            ))}

            {pending.map((request) => {
              const isSelected = selected.includes(request.id);
              const full = !isSelected && used >= seats;
              const secondsLeft = Math.max(0, Math.round((request.expiresAt - now) / 1000));
              return (
                <Pressable
                  key={request.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected, disabled: full }}
                  accessibilityLabel={`${request.passengerName}, ${request.pickup} → ${request.dropoff}, ${mnt(fareOf(request))}`}
                  onPress={() => toggle(request)}>
                  <Card style={[isSelected && styles.selectedCard, full && styles.fullCard]}>
                    <View style={styles.rowBetween}>
                      <Text style={[driverText.h3, styles.grow]} numberOfLines={2}>{request.pickup}  →  {request.dropoff}</Text>
                      <Text style={driverText.price}>{mnt(fareOf(request))}</Text>
                    </View>
                    <View style={styles.inner}>
                      <View style={[styles.check, isSelected && styles.checkOn]}>{isSelected ? <Text style={styles.checkMark}>✓</Text> : null}</View>
                      <View style={[styles.timer, secondsLeft < 20 && styles.timerUrgent]}><Text style={styles.timerText}>⏱ {secondsLeft < 100 ? `${secondsLeft}с` : formatClock(secondsLeft)}</Text></View>
                      <View style={styles.grow}>
                        <Text style={[driverText.body, driverText.bold]}>{request.passengerName} · ★ {request.rating}{request.gender === 'female' ? ' · ♀' : ''}</Text>
                        <Text style={driverText.small}>+{request.detourKm} км тойрох · +{request.extraMinutes} мин{request.luggage ? ' · ачаатай' : ''}</Text>
                      </View>
                    </View>
                  </Card>
                </Pressable>
              );
            })}

            {online && pending.length === 0 ? (
              <Card tone="muted">
                <Text style={driverText.h3}>Шинэ хүсэлт алга</Text>
                <Text style={driverText.small}>{expiredCount > 0 ? `${expiredCount} хүсэлтийн хугацаа дууссан. ` : ''}Таны чиглэлийн зорчигч хүсэлт илгээхийг хүлээж байна.</Text>
                <LimeButton title="Дахин хүлээх" tone="outline" onPress={() => refreshRequests()} />
              </Card>
            ) : null}

            <Card tone="lime">
              <View style={styles.rowBetween}>
                <View>
                  <Text style={driverText.small}>Багтаамж</Text>
                  <Text style={driverText.h2}>{used} / {seats} суудал</Text>
                </View>
                <View style={styles.right}>
                  <Text style={driverText.small}>Нийт (10% хассан)</Text>
                  <Text style={driverText.priceBig}>{mnt(after.revenueMnt)}</Text>
                </View>
              </View>
              <Text style={driverText.small}>Шатахууны нөхөлт {before.coveragePercent}% → <Text style={styles.successText}>{after.coveragePercent}%</Text> · машины зардлаас хэтрэхгүй</Text>
            </Card>
          </>
        ) : null}
      </Sheet>
    </DriverScreen>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 };

const styles = StyleSheet.create({
  topRow: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', gap: 8 },
  pill: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 20, backgroundColor: '#FFFFFF', ...shadow },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.muted },
  dotOn: { backgroundColor: c.success },
  pillText: { fontSize: 14, fontWeight: '800', color: c.muted },
  onlineText: { color: c.success },
  earn: { fontSize: 13, fontWeight: '900', color: c.text },
  seatPill: { right: 14, top: 70 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  grow: { flex: 1 },
  right: { alignItems: 'flex-end' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.cardMuted },
  check: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.line, backgroundColor: '#FFFFFF' },
  checkOn: { backgroundColor: c.success, borderColor: c.success },
  checkMark: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  timer: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: c.line },
  timerUrgent: { backgroundColor: c.amberSoft, borderColor: '#F5DDAE' },
  timerText: { fontSize: 12, fontWeight: '700', color: c.text },
  selectedCard: { borderColor: c.indigo, borderWidth: 1.5 },
  fullCard: { opacity: 0.45 },
  acceptedCard: { borderColor: '#9FD7B3' },
  successText: { color: c.success, fontWeight: '900' },
  footerRow: { flexDirection: 'row', gap: 10 },
  declineButton: { paddingHorizontal: 18 },
});
