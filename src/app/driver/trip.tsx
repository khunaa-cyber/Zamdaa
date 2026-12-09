import { PRICING_PARAMETERS } from '@domain/engines/pricing';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DriverMap, MapPill, type MapPoint, type MapStop } from '@/components/driver/DriverMap';
import { Card, DriverScreen, LimeButton, Row, SectionTitle, Stepper, Tag, TopBar, driverText, formatClock, mnt, useNow } from '@/components/driver/DriverUi';
import { driverStartGeo, driverStartXY, type GeoPoint, type HistoryEntry } from '@/features/driver/fixtures';
import { cancelOffer as cancelOfferAction, completeDropoff as completeDropoffAction, finishTrip as finishTripAction, markNoShow as markNoShowAction, verifyPickupPin as verifyPickupPinAction } from '@/features/driver/actions';
import { currentStop, tripEconomics, tripMinutes, waitingFeeMnt } from '@/features/driver/logic';
import { useDriverStore, type DriverRequest } from '@/features/driver/store';
import { confirmAction, showNotice } from '@/features/ui/dialogs';
import { goBack } from '@/features/ui/navigation';
import { driverColors as c } from '@/theme/tokens';

const FREE_WAIT_SECONDS = PRICING_PARAMETERS.freeWaitingMinutes * 60;
const STEPS = ['Нээлттэй', 'Дүүрсэн', 'Аялж байна', 'Хүргэж байна', 'Дууссан'] as const;
const short = (place: string) => place.split(' — ')[0];
const maskedPhone = (tail: string) => `+976 9••• ••${tail}`;

function secondsUntil(time: string, now: number): number {
  const [hours, minutes] = time.split(':').map(Number);
  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);
  return (target.getTime() - now) / 1000;
}

function callPassenger(name: string) {
  void showNotice('Демо дуудлага', `${name} руу залгах бодит холболт демо горимд байхгүй. Дугаар нууцлагдсан хэвээр байна.`);
}

type Finished = { entry: HistoryEntry; riders: DriverRequest[] };

export default function DriverTripScreen() {
  const now = useNow(1000);
  const trip = useDriverStore((state) => state.trip);
  const offer = useDriverStore((state) => state.offer);
  const routes = useDriverStore((state) => state.routes);
  const requests = useDriverStore((state) => state.requests);
  const ratings = useDriverStore((state) => state.ratings);
  const startTrip = useDriverStore((state) => state.startTrip);
  const arriveAtStop = useDriverStore((state) => state.arriveAtStop);
  const ratePassenger = useDriverStore((state) => state.ratePassenger);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);

  // ---------- Finished: summary + rating ----------
  if (finished) {
    return (
      <DriverScreen top={<TopBar title="Аялал дууслаа" onBack={() => router.replace('/driver')} />} footer={<LimeButton title="Орлого харах" onPress={() => router.replace('/driver/earnings')} />}>
        <View style={styles.body}>
          <Stepper steps={STEPS} current={4} />
          <Card tone="lime">
            <Text style={driverText.small}>Танд орох (10% шимтгэл хассан)</Text>
            <Text style={driverText.priceBig}>{mnt(finished.entry.earningsMnt)}</Text>
            <Row label="Хүргэсэн зорчигч" value={`${finished.entry.passengers} хүн`} />
            {finished.entry.noShows > 0 ? <Row label="Ирээгүй зорчигч" value={`${finished.entry.noShows} хүн · төлбөргүй`} /> : null}
            {finished.entry.waitingFeeMnt > 0 ? <Row label="Хүлээлтийн төлбөр" value={mnt(finished.entry.waitingFeeMnt)} /> : null}
          </Card>
          <SectionTitle>Зорчигчдод үнэлгээ өгөх</SectionTitle>
          {finished.riders.map((rider) => (
            <Card key={rider.id}>
              <Text style={driverText.h3}>{rider.passengerName}</Text>
              <View style={styles.stars}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable key={star} accessibilityRole="button" accessibilityLabel={`${rider.passengerName}-д ${star} од`} onPress={() => ratePassenger(rider.id, star)} style={styles.star}>
                    <Text style={[styles.starText, (ratings[rider.id] ?? 0) >= star && styles.starOn]}>★</Text>
                  </Pressable>
                ))}
              </View>
            </Card>
          ))}
          <LimeButton title="Нүүр рүү буцах" tone="outline" onPress={() => router.replace('/driver')} />
        </View>
      </DriverScreen>
    );
  }

  // ---------- Before the trip: the open offer ----------
  if (!trip) {
    const accepted = requests.filter((request) => request.status === 'accepted').sort((a, b) => a.pickupAt - b.pickupAt);
    const route = routes.find((item) => item.id === (offer?.routeId ?? accepted[0]?.routeId));
    if (!route) {
      return (
        <DriverScreen top={<TopBar title="Идэвхтэй санал" onBack={() => goBack('/driver')} />}>
          <View style={styles.body}>
            <Card tone="muted">
              <Text style={driverText.h2}>Идэвхтэй санал алга</Text>
              <Text style={driverText.small}>Хурдан санал гаргаж эсвэл ирсэн хүсэлтээс зорчигч сонгоод аяллаа эхлүүлнэ.</Text>
              <LimeButton icon="⚡" title="Хурдан санал гаргах" onPress={() => router.push('/driver/publish')} />
              <LimeButton title="Хүсэлтүүд рүү очих" tone="outline" onPress={() => router.replace('/driver/requests')} />
            </Card>
          </View>
        </DriverScreen>
      );
    }
    const full = accepted.length >= route.seats;
    const remaining = offer ? (offer.expiresAt - now) / 1000 : secondsUntil(route.departureTime, now);
    const perSeat = tripEconomics(route.routeKm, accepted).shares[0]?.fareMnt ?? 0;
    const emptySeats = Math.max(0, route.seats - accepted.length);

    async function cancel() {
      const ok = await confirmAction('Саналыг цуцлах уу?', accepted.length ? `${accepted.length} зорчигчид цуцалсан тухай мэдэгдэл очно (демо).` : 'Санал хаагдаж, шинэ хүсэлт ирэхгүй.', 'Цуцлах');
      if (ok) {
        await cancelOfferAction();
        router.replace('/driver');
      }
    }

    return (
      <DriverScreen
        top={<TopBar title="Идэвхтэй санал" onBack={() => goBack('/driver')} right={<Pressable accessibilityRole="button" accessibilityLabel="Саналыг цуцлах" onPress={() => void cancel()} style={styles.topAction}><Text style={styles.cancelText}>Цуцлах</Text></Pressable>} />}
        footer={<LimeButton title="Аяллыг эхлүүлэх" disabled={accepted.length === 0} onPress={() => startTrip()} />}>
        <View style={styles.body}>
          <Stepper steps={STEPS} current={full ? 1 : 0} />
          <View style={styles.statRow}>
            <Card style={styles.stat}>
              <Text style={styles.statIndigo}>{accepted.length} / {route.seats}</Text>
              <Text style={driverText.small}>суудал</Text>
            </Card>
            <Card tone="amber" style={styles.stat}>
              <Text style={styles.statAmber}>{remaining > 0 ? formatClock(remaining) : '0:00'}</Text>
              <Text style={[driverText.small, styles.amberText]}>{remaining > 0 ? 'үлдсэн' : 'хөдлөх цаг боллоо'}</Text>
            </Card>
          </View>
          <View style={styles.tags}>
            <Tag tone="amber" label={full ? 'Дүүрсэн' : 'Нээлттэй'} />
            {perSeat ? <Tag label={`${mnt(perSeat)} / суудал`} /> : null}
            <Tag label={`⚑ → ${short(route.to)}`} />
          </View>

          {accepted.map((request) => (
            <Card key={request.id}>
              <View style={styles.rowBetween}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${request.passengerName} руу залгах`} onPress={() => callPassenger(request.passengerName)} style={styles.phone}><Text style={styles.phoneIcon}>✆</Text></Pressable>
                <View style={styles.grow}>
                  <Text style={driverText.h3}>{request.passengerName}</Text>
                  <Text style={driverText.small}>{maskedPhone(request.phoneTail)}</Text>
                  <Text style={driverText.small}>Авах: {request.pickup}</Text>
                </View>
                <Tag tone="amber" label="Хүлээж байна" />
              </View>
            </Card>
          ))}
          {Array.from({ length: emptySeats }).map((_, index) => (
            <Pressable key={index} accessibilityRole="button" accessibilityLabel="Сул суудалд зорчигч нэмэх" onPress={() => router.replace('/driver/requests')}>
              <View style={styles.emptySeat}>
                <View style={styles.emptyIcon}><Text style={styles.emptyIconText}>+</Text></View>
                <Text style={driverText.small}>Зорчигч хүлээж байна</Text>
              </View>
            </Pressable>
          ))}
          <Text style={styles.footnote}>Зорчигч бүр суухдаа 4 оронтой кодоо хэлнэ. Үнэ зардал хуваалтаар тооцогдоно.</Text>
        </View>
      </DriverScreen>
    );
  }

  // ---------- During the trip: route + stop actions ----------
  const riders = requests.filter((request) => trip.stops.some((stop) => stop.requestId === request.id));
  const route = routes.find((item) => item.id === trip.routeId);
  const stop = currentStop(trip.stops);
  const request = riders.find((item) => item.id === stop?.requestId);
  const totalDetourKm = riders.reduce((sum, item) => sum + item.detourKm, 0);
  const waitedSeconds = stop?.arrivedAt ? (now - stop.arrivedAt) / 1000 : 0;
  const fee = request && stop?.status === 'arrived' ? waitingFeeMnt(request, riders.length, waitedSeconds / 60, totalDetourKm) : 0;
  const economics = tripEconomics(route?.routeKm ?? 12, riders);
  const noShowIds = new Set(trip.stops.filter((item) => item.status === 'no_show').map((item) => item.requestId));
  const income = economics.shares.filter((share) => !noShowIds.has(share.id)).reduce((sum, share) => sum + share.driverShareMnt, 0);
  const minutes = tripMinutes(route?.routeKm ?? 12, riders);
  const pickupsLeft = trip.stops.some((item) => item.kind === 'pickup' && (item.status === 'pending' || item.status === 'arrived'));
  const stepIndex = stop ? (pickupsLeft ? 2 : 3) : 4;

  const xyOf = (requestId: string, kind: 'pickup' | 'dropoff'): MapPoint => {
    const rider = riders.find((item) => item.id === requestId);
    return rider ? (kind === 'pickup' ? rider.pickupXY : rider.dropoffXY) : driverStartXY;
  };
  const startGeo: GeoPoint = route?.remote?.origin ?? driverStartGeo;
  const geoOf = (requestId: string, kind: 'pickup' | 'dropoff'): GeoPoint => {
    const rider = riders.find((item) => item.id === requestId);
    return rider ? (kind === 'pickup' ? rider.pickupGeo : rider.dropoffGeo) : startGeo;
  };
  const mapStops: MapStop[] = trip.stops
    .filter((item, index, all) => all.findIndex((other) => other.label === item.label) === index)
    .map((item) => {
      const point = xyOf(item.requestId, item.kind);
      const finishedStop = item.status === 'boarded' || item.status === 'dropped';
      return { id: item.id, label: item.label, x: point.x, y: point.y, tone: finishedStop ? 'done' : item.id === stop?.id ? (item.kind === 'pickup' ? 'pickup' : 'dropoff') : 'stop' };
    });
  const lastDone = [...trip.stops].reverse().find((item) => item.status !== 'pending' && item.status !== 'arrived');
  const carAt = stop?.status === 'arrived' ? xyOf(stop.requestId, stop.kind) : lastDone ? xyOf(lastDone.requestId, lastDone.kind) : driverStartXY;
  const routePoints = [driverStartXY, ...trip.stops.filter((item) => item.status !== 'skipped' && item.status !== 'no_show').map((item) => xyOf(item.requestId, item.kind))];
  const liveStops = trip.stops.filter((item) => item.status !== 'skipped' && item.status !== 'no_show');
  const carGeo = stop?.status === 'arrived' ? geoOf(stop.requestId, stop.kind) : lastDone ? geoOf(lastDone.requestId, lastDone.kind) : startGeo;
  const geo = {
    stops: mapStops.map((item) => {
      const source = trip.stops.find((s) => s.id === item.id);
      return { id: item.id, label: source ? `${source.kind === 'pickup' ? 'Авах' : 'Буух'}: ${item.label}` : item.label, tone: item.tone, location: source ? geoOf(source.requestId, source.kind) : startGeo };
    }),
    car: carGeo,
    route: [startGeo, ...liveStops.map((item) => geoOf(item.requestId, item.kind))],
  };

  async function verify() {
    if (!stop) return;
    const result = await verifyPickupPinAction(stop.id, pin);
    if (result.ok) {
      setPin('');
      setPinError(null);
    } else {
      setPinError(result.attemptsLeft > 0 ? `Код буруу байна. ${result.attemptsLeft} оролдлого үлдлээ.` : 'Олон удаа буруу орууллаа. Зорчигчтой холбогдох эсвэл “Ирсэнгүй” гэж тэмдэглэнэ үү.');
    }
  }

  async function noShow() {
    if (!stop || !request) return;
    const early = waitedSeconds < FREE_WAIT_SECONDS;
    const ok = await confirmAction('Зорчигч ирсэнгүй', `${request.passengerName}-г ирээгүй гэж тэмдэглэх үү? ${early ? 'Үнэгүй хүлээх 3 минут дуусаагүй байна. ' : ''}Зорчигчоос төлбөр авахгүй, бусдын үнэ өөрчлөгдөхгүй.`, 'Ирсэнгүй');
    if (ok) {
      await markNoShowAction(stop.id);
      setPin('');
      setPinError(null);
    }
  }

  async function finish() {
    const currentTrip = trip;
    const entry = await finishTripAction();
    if (entry && currentTrip) setFinished({ entry, riders: riders.filter((rider) => currentTrip.stops.some((item) => item.requestId === rider.id && item.kind === 'pickup' && item.status === 'boarded')) });
  }

  const sos = (
    <Pressable accessibilityRole="button" accessibilityLabel="SOS тусламж" onPress={() => void showNotice('Демо SOS', 'Демо горимд яаралтай тусламжийн байгууллагад мэдэгдэл илгээхгүй. Бодит аюултай үед 102 эсвэл 103 дугаарт залгана уу.')} style={styles.topAction}>
      <Text style={styles.cancelText}>SOS</Text>
    </Pressable>
  );

  return (
    <DriverScreen top={<TopBar title="Аяллын маршрут" onBack={() => goBack('/driver')} right={sos} />} footer={stop ? null : <LimeButton icon="⚑" title="Аяллыг дуусгах" onPress={() => void finish()} />}>
      <DriverMap height={240} stops={mapStops} route={routePoints} car={carAt} geo={geo} accessibilityLabel="Аяллын маршрут">
        <MapPill label={`${mnt(income)} · ${minutes} мин`} style={styles.tripPill} />
      </DriverMap>
      <View style={styles.body}>
        <Stepper steps={STEPS} current={stepIndex} />

        {stop && request ? (
          <Card tone="ink">
            <Text style={styles.kicker}>{stop.kind === 'pickup' ? 'ДАРААГИЙН ЗОГСООЛ · АВАХ' : 'ДАРААГИЙН ЗОГСООЛ · БУУЛГАХ'}</Text>
            <View style={styles.rowBetween}>
              <View style={styles.grow}>
                <Text style={styles.inkTitle}>{request.passengerName}</Text>
                <Text style={styles.inkSub}>{stop.label}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`${request.passengerName} руу залгах`} onPress={() => callPassenger(request.passengerName)} style={[styles.phone, styles.phoneDark]}><Text style={[styles.phoneIcon, styles.limeText]}>✆</Text></Pressable>
            </View>

            {stop.kind === 'pickup' && stop.status === 'pending' ? <LimeButton title="Авах цэгт ирлээ" style={styles.big} onPress={() => arriveAtStop(stop.id)} /> : null}

            {stop.kind === 'pickup' && stop.status === 'arrived' ? (
              <>
                <View style={styles.waitBox}>
                  <Text style={styles.inkSub}>Хүлээж буй хугацаа</Text>
                  <Text style={styles.waitClock}>{formatClock(waitedSeconds)}</Text>
                  <Text style={styles.waitNote}>
                    {waitedSeconds < FREE_WAIT_SECONDS
                      ? `Үнэгүй хүлээлт · ${formatClock(FREE_WAIT_SECONDS - waitedSeconds)} үлдлээ`
                      : fee > 0
                        ? `Хүлээлтийн төлбөр: ${mnt(fee)} (дээд хязгаартай)`
                        : 'Үнэ зардлын дээд хязгаарт хүрсэн тул хүлээлтийн төлбөр нэмэгдэхгүй'}
                  </Text>
                </View>
                <Text style={styles.inkSub}>Зорчигчоос 4 оронтой кодыг асууна уу</Text>
                <TextInput
                  accessibilityLabel="Зорчигчийн код"
                  value={pin}
                  onChangeText={(text) => { setPin(text.replace(/\D/g, '').slice(0, 4)); setPinError(null); }}
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="••••"
                  placeholderTextColor={c.muted}
                  editable={stop.pinAttemptsLeft > 0}
                  style={styles.pinInput}
                />
                {pinError ? <Text style={styles.pinError}>{pinError}</Text> : <Text style={styles.inkHint}>Демо: зорчигчийн код {request.pin}</Text>}
                <LimeButton title="Код шалгаад суулгах" style={styles.big} disabled={pin.length !== 4 || stop.pinAttemptsLeft <= 0} onPress={() => void verify()} />
                <LimeButton title="Зорчигч ирсэнгүй" tone="outline" onPress={() => void noShow()} />
              </>
            ) : null}

            {stop.kind === 'dropoff' ? <LimeButton icon="↦" title="Буулгалаа" style={styles.big} onPress={() => void completeDropoffAction(stop.id)} /> : null}
          </Card>
        ) : (
          <Card tone="success">
            <Text style={driverText.h2}>Бүх зогсоол дууслаа</Text>
            <Text style={driverText.small}>Аяллаа дуусгаж орлогоо бүртгүүлнэ үү.</Text>
          </Card>
        )}

        <SectionTitle>Маршрут</SectionTitle>
        {trip.stops.map((item, index) => {
          const isCurrent = item.id === stop?.id;
          const missed = item.status === 'no_show' || item.status === 'skipped';
          const done = item.status !== 'pending' && item.status !== 'arrived';
          const subtitle = missed ? 'Ирээгүй · төлбөргүй' : done ? (item.kind === 'pickup' ? 'Суусан' : 'Буусан') : isCurrent ? `Одоо · ${item.kind === 'pickup' ? 'авч байна' : 'буулгаж байна'}` : item.kind === 'pickup' ? 'Авах' : 'Буулгах';
          return (
            <View key={item.id} style={[styles.stopRow, isCurrent && styles.stopCurrent]}>
              <View style={[styles.stopNum, done && styles.stopDone, missed && styles.stopMissed, isCurrent && styles.stopNumCurrent]}>
                <Text style={[styles.stopNumText, (done || isCurrent) && styles.whiteText]}>{missed ? '–' : done ? '✓' : index + 1}</Text>
              </View>
              <View style={styles.grow}>
                <Text style={driverText.h3}>{item.label}</Text>
                <Text style={driverText.small}>{subtitle} · {item.passengerName}</Text>
              </View>
              <View style={styles.countBox}><Text style={styles.countText}>{item.kind === 'pickup' ? '+1' : '−1'}</Text></View>
            </View>
          );
        })}

        <Card tone="lime">
          <View style={styles.rowBetween}>
            <View>
              <Text style={driverText.small}>Нийт орлого (10% хассан)</Text>
              <Text style={driverText.priceBig}>{mnt(income)}</Text>
            </View>
            <View style={styles.right}>
              <Text style={driverText.small}>Хугацаа</Text>
              <Text style={driverText.h2}>{minutes} мин</Text>
            </View>
          </View>
        </Card>
      </View>
    </DriverScreen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 10 },
  topAction: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 },
  cancelText: { fontSize: 15, fontWeight: '800', color: c.danger },
  statRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 18 },
  statIndigo: { fontSize: 32, fontWeight: '900', color: c.indigo },
  statAmber: { fontSize: 32, fontWeight: '900', color: c.amber },
  amberText: { color: c.amber },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  right: { alignItems: 'flex-end' },
  phone: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigoSoft },
  phoneDark: { backgroundColor: c.inkSoft },
  phoneIcon: { fontSize: 18, color: c.indigo },
  limeText: { color: c.lime },
  emptySeat: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, marginBottom: 10, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.line },
  emptyIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cardMuted },
  emptyIconText: { fontSize: 18, color: c.muted },
  footnote: { fontSize: 11, color: c.muted, textAlign: 'center', marginTop: 4 },
  tripPill: { left: 12, bottom: 12 },
  kicker: { color: c.lime, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  inkTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  inkSub: { color: '#D8DAD6', fontSize: 13 },
  inkHint: { color: '#A9ADA8', fontSize: 11, textAlign: 'center' },
  big: { minHeight: 64 },
  waitBox: { alignItems: 'center', gap: 4, padding: 12, borderRadius: 14, backgroundColor: c.inkSoft },
  waitClock: { color: '#FFFFFF', fontSize: 32, fontWeight: '900' },
  waitNote: { color: c.lime, fontSize: 12, textAlign: 'center' },
  pinInput: { alignSelf: 'center', width: 210, minHeight: 60, textAlign: 'center', fontSize: 28, fontWeight: '900', letterSpacing: 12, color: c.text, backgroundColor: '#FFFFFF', borderRadius: 14 },
  pinError: { color: c.lime, textAlign: 'center', fontSize: 12 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginBottom: 8, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: '#FFFFFF' },
  stopCurrent: { borderColor: '#7BC897', borderWidth: 1.5, backgroundColor: c.successSoft },
  stopNum: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cardMuted },
  stopDone: { backgroundColor: c.success },
  stopMissed: { backgroundColor: c.muted },
  stopNumCurrent: { backgroundColor: c.indigo },
  stopNumText: { fontSize: 14, fontWeight: '900', color: c.muted },
  whiteText: { color: '#FFFFFF' },
  countBox: { minWidth: 34, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cardMuted },
  countText: { fontSize: 13, fontWeight: '900', color: c.text },
  stars: { flexDirection: 'row', gap: 4 },
  star: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  starText: { fontSize: 30, color: c.line },
  starOn: { color: '#F4B41A' },
});
