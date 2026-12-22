import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DriverMap, type MapStop } from '@/components/driver/DriverMap';
import { Card, Chip, DriverScreen, LimeButton, LocationNotice, Meter, Sheet, Tag, driverText, formatClock, useDriverLocation, useNow } from '@/components/driver/DriverUi';
import { AppIcon } from '@/components/ui/AppIcon';
import { signOut } from '@/features/auth/service';
import { useAuthStore } from '@/features/auth/store';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { toggleRoute as toggleRouteAction } from '@/features/driver/actions';
import { demoDriverProfile, driverStartXY, weekdayLabels, type RecurringRoute, type Weekday } from '@/features/driver/fixtures';
import { documentReminders, groupByStop, previewRequest, summarizeWeek, todaysRoutes } from '@/features/driver/logic';
import { mayPublishRoutes } from '@/features/driver/registration';
import { useDriverStore } from '@/features/driver/store';
import { useDriverAccess } from '@/features/driver/use-driver-access';
import { reviewText } from '@/features/driver/verification';
import { distanceBetweenPointsKm } from '@/features/database/postgis';
import { useGoogleRoute } from '@/features/maps/use-google-route';
import { showNotice } from '@/features/ui/dialogs';
import { formatMnt } from '@/features/ui/format';
import { driverColors as c } from '@/theme/tokens';

const allDays: Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const short = (place: string) => place.split(' — ')[0];

function daysLabel(days: readonly Weekday[]): string {
  if (days.length === 5 && [1, 2, 3, 4, 5].every((day) => days.includes(day as Weekday))) return 'Даваа–Баасан';
  if (days.length === 7) return 'Өдөр бүр';
  return allDays.filter((day) => days.includes(day)).map((day) => weekdayLabels[day]).join(', ');
}

export default function DriverHomeScreen() {
  const now = useNow(1000);
  const driverLocation = useDriverLocation();
  const online = useDriverStore((state) => state.online);
  const setOnline = useDriverStore((state) => state.setOnline);
  const routes = useDriverStore((state) => state.routes);
  const requests = useDriverStore((state) => state.requests);
  const trip = useDriverStore((state) => state.trip);
  const offer = useDriverStore((state) => state.offer);
  const history = useDriverStore((state) => state.history);
  const documents = useDriverStore((state) => state.documents);
  const source = useDriverStore((state) => state.source);
  const session = useAuthStore((state) => state.session);
  const authStatus = useAuthStore((state) => state.status);
  const leaveDemo = useAuthStore((state) => state.leaveDemo);
  const user = source === 'supabase' && session ? session.user : null;
  const metadataName = user?.user_metadata?.full_name;
  const driverName = user ? (typeof metadataName === 'string' && metadataName.trim() ? metadataName.trim() : user.email ?? 'Жолооч') : demoDriverProfile.name;

  const driverProfile = useDriverAccess().profile;
  const review = driverProfile && driverProfile.reviewStatus !== 'approved' ? driverProfile : null;

  const recurring = routes.filter((route) => !route.oneOff);
  const today = todaysRoutes(recurring, new Date(now));
  const pending = online ? requests.filter((request) => request.status === 'pending') : [];
  const accepted = requests.filter((request) => request.status === 'accepted');
  const activeRoute = routes.find((route) => route.id === (offer?.routeId ?? pending[0]?.routeId ?? accepted[0]?.routeId)) ?? today.next;
  const routeKm = activeRoute?.routeKm ?? 12;
  const groups = groupByStop(pending, driverLocation);
  const waiting = pending.length;
  const week = summarizeWeek(history);
  const reminders = documentReminders(documents);

  const startGeo = activeRoute?.remote?.origin ?? driverLocation;
  // The recurring route the driver is on (or is next today) is drawn as a highlighted band.
  const commuteRoute = activeRoute && !activeRoute.oneOff && activeRoute.active ? activeRoute : today.next;
  const commuteFrom = commuteRoute?.fromGeo ?? commuteRoute?.remote?.origin ?? null;
  const commuteTo = commuteRoute?.toGeo ?? commuteRoute?.remote?.destination ?? null;
  const commuteEnds = commuteRoute && commuteFrom && commuteTo ? {
    from: { id: `${commuteRoute.id}-from`, name: commuteRoute.from, address: '', location: commuteFrom },
    to: { id: `${commuteRoute.id}-to`, name: commuteRoute.to, address: '', location: commuteTo },
  } : null;
  // The way the driver chose when saving the route; Google's route only for older routes without one.
  const savedCommute = commuteRoute?.path && commuteRoute.path.length > 1 ? commuteRoute.path : null;
  const commuteQuery = useGoogleRoute(savedCommute ? null : commuteEnds?.from ?? null, savedCommute ? null : commuteEnds?.to ?? null);
  const commute = commuteEnds ? (savedCommute ?? (commuteQuery.data?.coordinates.length ? commuteQuery.data.coordinates : [commuteEnds.from.location, commuteEnds.to.location])) : [];
  const commuteKm = savedCommute ? savedCommute.reduce((km, point, index) => (index === 0 ? 0 : km + distanceBetweenPointsKm(savedCommute[index - 1], point)), 0) : commuteQuery.data?.distanceKm ?? null;
  const geo = {
    stops: [
      ...(commuteEnds ? [
        { id: 'commute-from', label: `Эхлэл: ${short(commuteEnds.from.name)}`, tone: 'route' as const, location: commuteEnds.from.location },
        { id: 'commute-to', label: `Төгсгөл: ${short(commuteEnds.to.name)}`, tone: 'route' as const, location: commuteEnds.to.location },
      ] : []),
      ...groups.map((group) => ({ id: group.stop, label: `Авах: ${group.stop}`, badge: String(group.requests.length), location: group.requests[0].pickupGeo })),
    ],
    car: startGeo,
    commute,
    radiusMeters: online ? 1500 : undefined,
  };
  const stops: MapStop[] = groups.map((group) => ({ id: group.stop, label: group.stop, x: group.xy.x, y: group.xy.y, badge: String(group.requests.length) }));

  function editRoute(route?: RecurringRoute) {
    router.push(route ? { pathname: '/driver/publish', params: { id: route.id } } : { pathname: '/driver/publish', params: { mode: 'recurring' } });
  }

  return (
    <DriverScreen>
      <DriverMap height={430} stops={stops} car={driverStartXY} radius={online ? { ...driverStartXY, size: 210 } : null} geo={geo} accessibilityLabel={`Газрын зураг: ойролцоо ${waiting} зорчигч хүлээж байна`}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: online }}
            accessibilityLabel={online ? 'Онлайн — офлайн болох' : 'Офлайн — онлайн болох'}
            onPress={() => setOnline(!online)}
            style={styles.pill}>
            <View style={[styles.dot, online && styles.dotOn]} />
            <Text style={[styles.pillText, online && styles.onlineText]}>{online ? 'Онлайн' : 'Офлайн'}</Text>
            <AppIcon name="swap" size={16} color={c.muted} />
          </Pressable>
          <View style={styles.grow} />
          <Pressable accessibilityRole="button" accessibilityLabel={reminders.length ? `Мэдэгдэл, ${reminders.length}` : 'Мэдэгдэл'} onPress={() => void showNotice('Мэдэгдэл', reminders.length ? reminders.map((item) => `${item.title} ${item.expiresInDays} хоногийн дараа дуусна.`).join('\n') : 'Шинэ мэдэгдэл алга.')} style={styles.round}>
            <AppIcon name="bell" color={c.text} />
            {reminders.length ? <View style={styles.redDot} /> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Энэ долоо хоногийн орлого ${formatMnt(week.earningsMnt)}`} onPress={() => router.push('/driver/earnings')} style={styles.pill}>
            <Text style={styles.earnText}>{formatMnt(week.earningsMnt)}</Text>
            <AppIcon name="chart" size={16} color={c.indigo} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Профайл ба зорчигч горим руу шилжих" onPress={() => router.push('/profile')} style={[styles.round, styles.avatar]}>
            <Text style={styles.avatarText}>{driverName.slice(0, 1)}</Text>
          </Pressable>
        </View>
        {commuteRoute && commuteEnds ? (
          <View pointerEvents="none" style={styles.commutePill}>
            <View style={styles.commuteSwatch} />
            <Text style={styles.commuteText} numberOfLines={1}>{commuteRoute.departureTime} · {short(commuteRoute.from)} → {short(commuteRoute.to)}{commuteKm ? ` · ${commuteKm.toFixed(1)} км` : ''}</Text>
          </View>
        ) : null}
      </DriverMap>

      <Sheet>
        <LocationNotice />
        {review ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Баримт баталгаажуулах: ${reviewText[review.reviewStatus].label}`} onPress={() => router.push(review.reviewStatus === 'submitted' ? '/driver/documents' : '/driver/onboarding')}>
            <Card tone="amber">
              <View style={styles.warnRow}><AppIcon name="document" size={16} color={c.text} /><Text style={[driverText.h3, styles.grow]}>{reviewText[review.reviewStatus].label}</Text><Text style={styles.chev}>›</Text></View>
              <Text style={driverText.small}>{reviewText[review.reviewStatus].detail}</Text>
              {review.graceUntil && mayPublishRoutes(review, new Date(now)) ? <Text style={driverText.small}>{new Date(review.graceUntil).toLocaleDateString('sv-SE')} хүртэл чиглэл тань хэвээр харагдана.</Text> : null}
            </Card>
          </Pressable>
        ) : null}
        {trip ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Идэвхтэй аялал руу очих" onPress={() => router.push('/driver/trip')}>
            <Card tone="ink">
              <Text style={styles.inkKicker}>ИДЭВХТЭЙ АЯЛАЛ</Text>
              <Text style={styles.inkTitle}>{trip.stops.filter((stop) => stop.status !== 'pending' && stop.status !== 'arrived').length}/{trip.stops.length} зогсоол дууссан · үргэлжлүүлэх ›</Text>
            </Card>
          </Pressable>
        ) : null}

        {!trip && (offer || accepted.length > 0) && activeRoute ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Идэвхтэй санал руу очих" onPress={() => router.push('/driver/trip')}>
            <Card tone="lime">
              <View style={styles.rowBetween}>
                <Text style={driverText.h3}>Идэвхтэй санал · → {short(activeRoute.to)}</Text>
                <Text style={styles.chev}>›</Text>
              </View>
              <View style={styles.tags}>
                <Tag tone="indigo" label={`${accepted.length}/${activeRoute.seats} суудал`} />
                {offer ? <Tag tone="amber" label={`${formatClock((offer.expiresAt - now) / 1000)} үлдсэн`} /> : <Tag tone="muted" label={`${activeRoute.departureTime} хөдөлнө`} />}
              </View>
            </Card>
          </Pressable>
        ) : null}

        <View style={styles.sheetHead}>
          <AppIcon name="bus" color={c.indigoBright} />
          <Text accessibilityRole="header" style={[styles.sheetTitle, styles.grow]}>Ойролцоох буудлууд</Text>
          {!trip ? (
            <Pressable accessibilityRole="button" accessibilityLabel={offer ? 'Саналаа шинэчлэх' : 'Хурдан санал өгөх'} hitSlop={6} onPress={() => router.push('/driver/publish')} style={({ pressed }) => [styles.offerPill, pressed && styles.pressed]}>
              <Text style={styles.offerPillText}>{offer ? 'Санал засах' : '+ Санал өгөх'}</Text>
            </Pressable>
          ) : null}
        </View>
        {online ? (
          <>
            {groups.length === 0 ? (
              <Card tone="muted">
                <Text style={driverText.h3}>Одоогоор хүлээж буй зорчигч алга</Text>
                <Text style={driverText.small}>Хурдан санал гаргавал таны чиглэлийн зорчигчид шууд харна.</Text>
              </Card>
            ) : null}
            {groups.map((group) => (
              <Pressable key={group.stop} accessibilityRole="button" accessibilityLabel={`${group.stop}, ${group.requests.length} хүн хүлээж байна`} onPress={() => router.push('/driver/requests')}>
                <Card>
                  <View style={styles.rowBetween}>
                    <View style={styles.grow}>
                      <Text style={driverText.h3}>{group.stop}</Text>
                      <Text style={driverText.small}>Авах цэг{activeRoute ? ` · ${short(activeRoute.from)} – ${short(activeRoute.to)}` : ''}</Text>
                    </View>
                    <Text style={driverText.small}>{group.distanceKm.toFixed(1)} км</Text>
                    <Tag tone="success" label={`${group.requests.length} хүн`} />
                  </View>
                  <View style={styles.divider} />
                  {group.requests.map((request) => {
                    const fare = previewRequest(routeKm, accepted, request).after.shares.find((share) => share.id === request.id)?.fareMnt ?? 0;
                    return (
                      <View key={request.id} style={styles.destRow}>
                        <Text style={styles.arrow}>→</Text>
                        <Text style={[driverText.body, styles.grow]} numberOfLines={1}>Буух: {request.dropoff}</Text>
                        <Text style={driverText.small}>1 хүн</Text>
                        <Text style={styles.fare}>{formatMnt(fare)}</Text>
                      </View>
                    );
                  })}
                </Card>
              </Pressable>
            ))}
          </>
        ) : (
          <Card tone="muted">
            <Text style={driverText.h2}>Та офлайн байна</Text>
            <Text style={driverText.small}>Онлайн болбол ойролцоох буудлуудад хүлээж буй, таны чиглэлийн зорчигчид харагдана.</Text>
            <LimeButton title="Онлайн болох" onPress={() => setOnline(true)} />
          </Card>
        )}

        {reminders.map((document) => (
          <Card key={document.id} tone="amber">
            <View style={styles.warnRow}><AppIcon name="warning" size={16} color={c.text} /><Text style={[driverText.h3, styles.grow]}>{document.title} {document.expiresInDays} хоногийн дараа дуусна</Text></View>
            <Text style={driverText.small}>Хугацаа дуусвал санал гаргах түр хаагдана. 14 хоногийн өмнөөс сануулж байна.</Text>
          </Card>
        ))}

        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>Давтагдах маршрут</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Шинэ давтагдах маршрут" onPress={() => editRoute()} style={styles.link}><Text style={styles.linkText}>+ Нэмэх</Text></Pressable>
        </View>
        {source === 'supabase' && recurring.length === 0 ? <Text style={driverText.small}>Өгөгдлийн санд давтагдах маршрут алга. “+ Нэмэх”-ээр үүсгэнэ үү.</Text> : null}
        {recurring.map((route) => (
          <Card key={route.id} style={!route.active ? styles.inactive : undefined}>
            <View style={styles.rowBetween}>
              <Text style={styles.time}>{route.departureTime}</Text>
              <View style={styles.grow}>
                <Text style={driverText.h3}>{short(route.from)} → {short(route.to)}</Text>
                <Text style={driverText.small}>{daysLabel(route.days)} · {route.seats} суудал · {route.routeKm} км{today.next?.id === route.id ? ' · өнөөдөр' : ''}</Text>
              </View>
            </View>
            <View style={styles.tags}>
              <Chip role="checkbox" label={route.active ? 'Идэвхтэй' : 'Зогсоосон'} selected={route.active} accessibilityLabel={`${route.departureTime} маршрут ${route.active ? 'идэвхтэй' : 'зогсоосон'}`} onPress={() => void toggleRouteAction(route.id)} />
              <Chip role="button" label="Засах" selected={false} accessibilityLabel={`${route.departureTime} маршрут засах`} onPress={() => editRoute(route)} />
            </View>
          </Card>
        ))}

        <Pressable accessibilityRole="button" accessibilityLabel="Орлогын дэлгэрэнгүй" onPress={() => router.push('/driver/earnings')}>
          <Card>
            <View style={styles.rowBetween}>
              <View style={styles.grow}>
                <Text style={driverText.small}>Энэ долоо хоног · 10% шимтгэл хассан</Text>
                <Text style={driverText.priceBig}>{formatMnt(week.earningsMnt)}</Text>
              </View>
              <View style={styles.right}>
                <Text style={driverText.small}>Шатахуун нөхсөн</Text>
                <Text style={[driverText.h2, styles.successText]}>{week.coveragePercent}%</Text>
              </View>
            </View>
            <Meter percent={week.coveragePercent} />
            <Text style={driverText.small}>{week.trips} аялал · {week.passengers} зорчигч · ≈ {week.co2Kg} кг CO₂ бууруулсан</Text>
          </Card>
        </Pressable>
        {source === 'supabase' && user ? (
          <Card tone="success">
            <View style={styles.rowBetween}>
              <View style={styles.grow}>
                <Text style={driverText.h3}>{driverName} · өгөгдлийн сан</Text>
                <Text style={driverText.small}>{user.email} · маршрут, захиалга таны бүртгэлээс уншигдаж байна</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Гарах" onPress={() => void signOut()} style={styles.link}><Text style={styles.linkText}>Гарах</Text></Pressable>
            </View>
          </Card>
        ) : isSupabaseConfigured && authStatus === 'demo' ? (
          <Card tone="muted">
            <Text style={driverText.h3}>Демо өгөгдөл харагдаж байна</Text>
            <Text style={driverText.small}>Жолоочийн бүртгэлээрээ нэвтэрвэл бодит маршрут, захиалгууд өгөгдлийн сангаас ирнэ.</Text>
            <LimeButton title="Нэвтэрч өгөгдлийн сантай холбогдох" tone="ink" onPress={leaveDemo} />
          </Card>
        ) : null}

        <Text style={styles.footnote}>Үнэ: зорчигч бүр км тутамд 800₮, үүний 10% нь платформын шимтгэл</Text>
      </Sheet>
    </DriverScreen>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 };

const styles = StyleSheet.create({
  commutePill: { position: 'absolute', top: 66, left: 12, maxWidth: '86%', flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: c.ink },
  commuteSwatch: { width: 18, height: 6, borderRadius: 3, backgroundColor: c.lime },
  commuteText: { flexShrink: 1, fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  topRow: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#FFFFFF', ...shadow },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.muted },
  dotOn: { backgroundColor: c.success },
  pillText: { fontSize: 13, fontWeight: '800', color: c.muted },
  onlineText: { color: c.text },
  earnText: { fontSize: 13, fontWeight: '800', color: c.text },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', ...shadow },
  redDot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: c.danger, borderWidth: 1.5, borderColor: '#FFFFFF' },
  avatar: { backgroundColor: c.indigoSoft },
  avatarText: { fontSize: 16, fontWeight: '900', color: c.indigo },
  grow: { flex: 1 },
  warnRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  right: { alignItems: 'flex-end' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chev: { fontSize: 22, color: c.text },
  inkKicker: { color: c.lime, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  inkTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6, marginBottom: 10 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: c.text },
  divider: { height: 1, backgroundColor: c.line },
  offerPill: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 17, backgroundColor: c.lime },
  offerPillText: { fontSize: 12, fontWeight: '800', color: c.ink },
  pressed: { opacity: 0.75 },
  destRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 },
  arrow: { color: c.muted, fontSize: 14 },
  fare: { minWidth: 70, textAlign: 'right', fontSize: 14, color: c.muted, fontWeight: '700' },
  link: { minHeight: 36, justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '900', color: c.indigo },
  time: { fontSize: 22, fontWeight: '900', color: c.text },
  inactive: { opacity: 0.6 },
  successText: { color: c.success },
  footnote: { fontSize: 11, color: c.muted, textAlign: 'center', marginTop: 6 },
});
