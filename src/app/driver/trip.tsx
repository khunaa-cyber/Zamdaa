import { PRICING_PARAMETERS } from '@domain/engines/pricing';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DriverMap, type MapPoint, type MapStop } from '@/components/driver/DriverMap';
import { Card, DriverScreen, LimeButton, Row, SectionTitle, Stepper, Tag, TopBar, driverText, formatClock, useNow } from '@/components/driver/DriverUi';
import { AppIcon } from '@/components/ui/AppIcon';
import { CodeInput } from '@/components/ui/CodeInput';
import { driverStartGeo, driverStartXY, type GeoPoint, type HistoryEntry } from '@/features/driver/fixtures';
import { cancelOffer as cancelOfferAction, completeDropoff as completeDropoffAction, finishTrip as finishTripAction, markNoShow as markNoShowAction, verifyPickupPin as verifyPickupPinAction, startTrip } from '@/features/driver/actions';
import { currentStop, tripEconomics, tripMinutes, waitingFeeMnt } from '@/features/driver/logic';
import { useDriverStore, type DriverRequest } from '@/features/driver/store';
import { confirmAction, showNotice } from '@/features/ui/dialogs';
import { finishFlow, goBack } from '@/features/ui/navigation';
import { formatMnt } from '@/features/ui/format';
import { colors, driverColors as c } from '@/theme/tokens';

const STAR_ON = '#F4B41A';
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
  const arriveAtStop = useDriverStore((state) => state.arriveAtStop);
  const ratePassenger = useDriverStore((state) => state.ratePassenger);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);
  const [finished, setFinished] = useState<Finished | null>(null);

  // ---------- Finished: summary + rating ----------
  if (finished) {
    return (
      <DriverScreen top={<TopBar title="Аялал дууслаа" onBack={() => finishFlow('/driver')} />} footer={<LimeButton title="Орлого харах" onPress={() => router.replace('/driver/earnings')} />}>
        <View style={styles.body}>
          <Stepper steps={STEPS} current={4} />
          <Card tone="lime">
            <Text style={driverText.small}>Танд орох (10% шимтгэл хассан)</Text>
            <Text style={driverText.priceBig}>{formatMnt(finished.entry.earningsMnt)}</Text>
            <Row label="Хүргэсэн зорчигч" value={`${finished.entry.passengers} хүн`} />
            {finished.entry.noShows > 0 ? <Row label="Ирээгүй зорчигч" value={`${finished.entry.noShows} хүн · төлбөргүй`} /> : null}
            {finished.entry.waitingFeeMnt > 0 ? <Row label="Хүлээлтийн төлбөр" value={formatMnt(finished.entry.waitingFeeMnt)} /> : null}
          </Card>
          <SectionTitle>Зорчигчдод үнэлгээ өгөх</SectionTitle>
          {finished.riders.map((rider) => (
            <Card key={rider.id}>
              <Text style={driverText.h3}>{rider.passengerName}</Text>
              <View style={styles.stars}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable key={star} accessibilityRole="button" accessibilityLabel={`${rider.passengerName}-д ${star} од`} onPress={() => ratePassenger(rider.id, star)} style={styles.star}>
                    <AppIcon name={(ratings[rider.id] ?? 0) >= star ? 'star' : 'starEmpty'} size={30} color={(ratings[rider.id] ?? 0) >= star ? STAR_ON : colors.controlLine} />
                  </Pressable>
                ))}
              </View>
            </Card>
          ))}
          <LimeButton title="Нүүр рүү буцах" tone="outline" onPress={() => finishFlow('/driver')} />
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
              <LimeButton icon="bolt" title="Хурдан санал гаргах" onPress={() => router.push('/driver/publish')} />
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
        finishFlow('/driver');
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
            {perSeat ? <Tag label={`${formatMnt(perSeat)} / суудал`} /> : null}
            <Tag label={`→ ${short(route.to)}`} />
          </View>

          {accepted.map((request) => (
            <Card key={request.id}>
              <View style={styles.rowBetween}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${request.passengerName} руу залгах`} onPress={() => callPassenger(request.passengerName)} style={styles.phone}><AppIcon name="phone" color={c.indigoBright} /></Pressable>
                <View style={styles.grow}>
                  <Text style={driverText.h3}>{request.passengerName}</Text>
                  <Text style={driverText.small}>{maskedPhone(request.phoneTail)}</Text>
                </View>
                <Tag tone="success" label="Баталгаажсан" />
              </View>
              <LimeButton title={`Авах цэг: ${request.pickup}`} accessibilityLabel={`${request.passengerName}-г авах цэгийн мэдээлэл`} tone="outline" style={styles.cardButton} onPress={() => void showNotice(request.passengerName, `Авах: ${request.pickup}\nБуулгах: ${request.dropoff}`)} />
            </Card>
          ))}
          {Array.from({ length: emptySeats }).map((_, index) => (
            <Pressable key={index} accessibilityRole="button" accessibilityLabel="Сул суудалд зорчигч нэмэх" onPress={() => router.replace('/driver/requests')}>
              <View style={styles.emptySeat}>
                <View style={styles.emptyIcon}><AppIcon name="addPerson" size={18} color={c.muted} /></View>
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
    // The planned road path once it is ready, straight lines between the stops until then.
    route: trip.plannedPath && trip.plannedPath.length > 1 ? trip.plannedPath : [startGeo, ...liveStops.map((item) => geoOf(item.requestId, item.kind))],
  };

  async function verify() {
    if (!stop || checkingPin) return;
    setCheckingPin(true);
    const result = await verifyPickupPinAction(stop.id, pin);
    setCheckingPin(false);
    if (result.ok) {
      setPin('');
      setPinError(null);
    } else {
      // A wrong code is retyped from scratch; after a connection error the same code is sent again.
      if (!result.message) setPin('');
      setPinError(result.message ? result.message : result.attemptsLeft > 0 ? `Код буруу байна. ${result.attemptsLeft} оролдлого үлдлээ.` : 'Олон удаа буруу орууллаа. Зорчигчтой холбогдох эсвэл “Ирсэнгүй” гэж тэмдэглэнэ үү.');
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

  // One large button always carries the next step of the trip.
  const footer = !stop ? (
    <LimeButton icon="flag" title="Аяллыг дуусгах" onPress={() => void finish()} />
  ) : stop.kind === 'dropoff' ? (
    <LimeButton icon="check" title={`${stop.passengerName} · Буулгалаа`} onPress={() => void completeDropoffAction(stop.id)} />
  ) : stop.status === 'arrived' ? (
    <LimeButton title={checkingPin ? 'Шалгаж байна…' : 'Код шалгаад суулгах'} disabled={checkingPin || pin.length !== 4 || stop.pinAttemptsLeft <= 0} onPress={() => void verify()} />
  ) : (
    <LimeButton icon="pin" title="Авах цэгт ирлээ" onPress={() => arriveAtStop(stop.id)} />
  );

  return (
    <DriverScreen top={<TopBar title="Аяллын маршрут" onBack={() => goBack('/driver')} right={sos} />} footer={footer}>
      <DriverMap height={220} stops={mapStops} route={routePoints} car={carAt} geo={geo} accessibilityLabel="Аяллын маршрут" />
      <View style={styles.body}>
        <SectionTitle>Маршрут</SectionTitle>
        {trip.stops.map((item, index) => {
          const isCurrent = item.id === stop?.id;
          const missed = item.status === 'no_show' || item.status === 'skipped';
          const done = item.status !== 'pending' && item.status !== 'arrived';
          const subtitle = missed ? 'Ирээгүй · төлбөргүй' : done ? (item.kind === 'pickup' ? 'Суусан' : 'Буусан') : isCurrent ? `Одоо · ${item.kind === 'pickup' ? 'авч байна' : 'буулгаж байна'}` : item.kind === 'pickup' ? 'Авах' : 'Буулгах';
          return (
            <View key={item.id} style={[styles.stopCard, isCurrent && styles.stopCurrent]}>
              <View style={styles.rowBetween}>
                <View style={[styles.stopNum, (done || isCurrent) && styles.stopDone, missed && styles.stopMissed]}>
                  {done && !missed ? <AppIcon name="check" size={18} color={c.sheet} /> : <Text style={[styles.stopNumText, (done || isCurrent) && styles.whiteText]}>{missed ? '–' : index + 1}</Text>}
                </View>
                <View style={styles.grow}>
                  <Text style={driverText.h3}>{item.label}</Text>
                  <Text style={driverText.small}>{subtitle} · {item.passengerName}</Text>
                </View>
                {isCurrent ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${item.passengerName} руу залгах`} onPress={() => callPassenger(item.passengerName)} style={styles.phone}><AppIcon name="phone" color={c.indigoBright} /></Pressable>
                ) : null}
                <View style={styles.countBox}><Text style={styles.countText}>{item.kind === 'pickup' ? '+1' : '−1'}</Text></View>
              </View>

              {isCurrent && request && item.kind === 'pickup' && item.status === 'arrived' ? (
                <View style={styles.boarding}>
                  <View style={styles.waitBox}>
                    <Text style={driverText.small}>Хүлээж буй хугацаа</Text>
                    <Text style={styles.waitClock}>{formatClock(waitedSeconds)}</Text>
                    <Text style={styles.waitNote}>
                      {waitedSeconds < FREE_WAIT_SECONDS
                        ? `Үнэгүй хүлээлт · ${formatClock(FREE_WAIT_SECONDS - waitedSeconds)} үлдлээ`
                        : fee > 0
                          ? `Хүлээлтийн төлбөр: ${formatMnt(fee)} (дээд хязгаартай)`
                          : 'Үнэ зардлын дээд хязгаарт хүрсэн тул хүлээлтийн төлбөр нэмэгдэхгүй'}
                    </Text>
                  </View>
                  <Text style={[driverText.small, styles.center]}>Зорчигчоос 4 оронтой кодыг асууна уу</Text>
                  <CodeInput
                    label="Зорчигчийн код"
                    value={pin}
                    onChange={(digits) => { setPin(digits); setPinError(null); }}
                    editable={item.pinAttemptsLeft > 0}
                    invalid={pinError !== null}
                  />
                  <Text style={[driverText.small, styles.center, pinError ? styles.pinError : null]}>{pinError ?? (request.pin ? `Демо: зорчигчийн код ${request.pin}` : 'Код зорчигчийн аяллын дэлгэц дээр харагдана')}</Text>
                  <LimeButton title="Зорчигч ирсэнгүй" tone="outline" style={styles.cardButton} onPress={() => void noShow()} />
                </View>
              ) : null}
            </View>
          );
        })}

        <Card tone="lavender">
          <View style={styles.rowBetween}>
            <View style={styles.moneyIcon}><AppIcon name="money" color={c.success} /></View>
            <View style={styles.grow}>
              <Text style={driverText.small}>Нийт орлого (10% хассан)</Text>
              <Text style={driverText.priceBig}>{formatMnt(income)}</Text>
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
  statIndigo: { fontSize: 28, fontWeight: '900', color: c.indigoBright },
  statAmber: { fontSize: 28, fontWeight: '900', color: c.amber },
  amberText: { color: c.amber },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  right: { alignItems: 'flex-end' },
  phone: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigoSoft },
  emptySeat: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, marginBottom: 10, borderRadius: 18, backgroundColor: c.indigoSoft },
  emptyIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.line },
  footnote: { fontSize: 11, color: c.muted, textAlign: 'center', marginTop: 4 },
  waitBox: { alignItems: 'center', gap: 4, padding: 12, borderRadius: 14, backgroundColor: c.amberSoft },
  waitClock: { color: c.amber, fontSize: 32, fontWeight: '900' },
  waitNote: { color: c.amber, fontSize: 12, textAlign: 'center' },
  pinError: { color: c.danger },
  stopCard: { gap: 12, padding: 12, marginBottom: 10, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: '#FFFFFF' },
  stopCurrent: { borderColor: c.success, borderWidth: 1.5 },
  boarding: { gap: 10 },
  center: { textAlign: 'center' },
  cardButton: { minHeight: 44 },
  moneyIcon: { width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.sheet },
  stopNum: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cardMuted },
  stopDone: { backgroundColor: c.success },
  stopMissed: { backgroundColor: c.muted },
  stopNumText: { fontSize: 14, fontWeight: '900', color: c.muted },
  whiteText: { color: '#FFFFFF' },
  countBox: { minWidth: 34, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cardMuted },
  countText: { fontSize: 13, fontWeight: '900', color: c.text },
  stars: { flexDirection: 'row', gap: 4 },
  star: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
