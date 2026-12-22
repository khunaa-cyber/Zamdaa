import { StyleSheet, Text, View } from 'react-native';

import { Card, DriverScreen, LimeButton, Meter, Row, SectionTitle, TopBar, driverText } from '@/components/driver/DriverUi';
import { weekdayLabels, type Weekday } from '@/features/driver/fixtures';
import { summarizeWeek } from '@/features/driver/logic';
import { useDriverStore } from '@/features/driver/store';
import { showNotice } from '@/features/ui/dialogs';
import { finishFlow, goBack } from '@/features/ui/navigation';
import { formatMnt } from '@/features/ui/format';
import { driverColors as c } from '@/theme/tokens';

const WEEKS_PER_MONTH = 52 / 12;

function formatDay(iso: string): string {
  const date = new Date(iso);
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export default function EarningsScreen() {
  const history = useDriverStore((state) => state.history);
  const source = useDriverStore((state) => state.source);
  const week = summarizeWeek(history);
  const maximum = Math.max(1, ...week.byDay);
  const monthlyMnt = Math.round(week.earningsMnt * WEEKS_PER_MONTH);
  const waitingTotal = history.reduce((sum, entry) => sum + entry.waitingFeeMnt, 0);
  const noShows = history.reduce((sum, entry) => sum + entry.noShows, 0);
  const latest = history[history.length - 1];

  return (
    <DriverScreen top={<TopBar title="Орлого" onBack={() => goBack('/driver')} />}>
      <View style={styles.body}>
        <Card tone="ink" style={styles.hero}>
          <Text style={styles.kicker}>ЭНЭ ДОЛОО ХОНОГ</Text>
          <Text style={styles.heroValue}>{formatMnt(week.earningsMnt)}</Text>
          <Text style={styles.heroSub}>{week.trips} аялал · {week.passengers} зорчигч · {week.passengerKm} зорчигч-км</Text>
          <Meter percent={week.coveragePercent} />
          <Text style={styles.heroSub}>Шатахууны зардлын <Text style={styles.lime}>{week.coveragePercent}%</Text>-ийг нөхөв · 10% платформын шимтгэл хассан</Text>
        </Card>

        <View style={styles.statRow}>
          <Card style={styles.stat}><Text style={driverText.small}>Сарын төсөөлөл</Text><Text style={driverText.price}>≈ {formatMnt(monthlyMnt)}</Text></Card>
          <Card style={styles.stat}><Text style={driverText.small}>Шатахуун · {Math.round(week.vehicleKm * 10) / 10} км</Text><Text style={driverText.h3}>{formatMnt(week.fuelCostMnt)}</Text></Card>
        </View>

        {latest ? (
          <Card tone="lime">
            <Text style={driverText.small}>Сүүлийн аялал · {latest.label}</Text>
            <View style={styles.rowBetween}>
              <Text style={driverText.priceBig}>{formatMnt(latest.earningsMnt)}</Text>
              <Text style={driverText.h3}>{latest.passengers} зорчигч · {latest.vehicleKm} км</Text>
            </View>
          </Card>
        ) : null}

        <SectionTitle>Өдрийн орлого</SectionTitle>
        <Card>
          <View style={styles.chart}>
            {week.byDay.map((value, index) => {
              const label = weekdayLabels[(index + 1) as Weekday];
              const best = value === maximum && value > 0;
              return (
                <View key={label} style={styles.barColumn}>
                  <Text style={styles.barValue}>{value ? `${(value / 1000).toFixed(1)}k` : '—'}</Text>
                  <View style={[styles.bar, best && styles.barBest, value === 0 && styles.barEmpty, { height: value ? 24 + (value / maximum) * 80 : 4 }]} />
                  <Text style={styles.barLabel}>{label}</Text>
                </View>
              );
            })}
          </View>
        </Card>

        <Card tone="success">
          <Text style={driverText.small}>Тооцоолсон CO₂ хэмнэлт</Text>
          <Text style={[driverText.h1, styles.successText]}>{week.co2Kg >= 0 ? '+' : ''}{week.co2Kg.toFixed(2)} кг</Text>
          <Text style={driverText.small}>{week.pendingCo2Trips > 0 ? `${week.pendingCo2Trips} аяллын CO₂ зорчигчийн судалгааны хариу ирсний дараа тооцогдоно. ` : ''}Тооцоолсон үнэлгээ, хэмжсэн үр дүн биш.</Text>
        </Card>

        <Card>
          <Row label="Хүлээлтийн төлбөр" value={formatMnt(waitingTotal)} />
          <Row label="Ирээгүй зорчигч" value={`${noShows} удаа`} />
          <Row label="Буцаалт" value={formatMnt(0)} />
          <LimeButton title="Орлого татах" tone="outline" onPress={() => void showNotice('Демо горим', 'Бодит төлбөр шилжүүлэлт демо горимд байхгүй. 2-р үе шатанд банкны дансанд долоо хоног бүр шилжүүлнэ.')} />
        </Card>

        <SectionTitle>Аяллын түүх</SectionTitle>
        {[...history].reverse().map((entry) => (
          <View key={entry.id} style={styles.historyRow}>
            <View style={styles.day}><Text style={styles.dayText}>{weekdayLabels[(entry.dayIndex + 1) as Weekday]}</Text></View>
            <View style={styles.grow}>
              <Text style={driverText.h3}>{entry.label}</Text>
              <Text style={driverText.small}>{entry.dateIso ? `${formatDay(entry.dateIso)} · ` : ''}{entry.passengers} зорчигч · {entry.vehicleKm} км{entry.noShows > 0 ? ` · ${entry.noShows} ирээгүй` : ''}{entry.waitingFeeMnt > 0 ? ` · хүлээлт ${formatMnt(entry.waitingFeeMnt)}` : ''}</Text>
            </View>
            <Text style={[driverText.price, entry.earningsMnt === 0 && styles.muted]}>{formatMnt(entry.earningsMnt)}</Text>
          </View>
        ))}

        <LimeButton title="Нүүр рүү буцах" tone="outline" onPress={() => finishFlow('/driver')} />
        <Text style={styles.footnote}>{source === 'supabase' ? 'Долоо хоногийн дүн энэ Даваа гарагаас, түүх сүүлийн 30 хоногийн буулгасан зорчигчдоос тооцов. Төлбөрийн бодит дүн серверээс ирнэ.' : 'Бүх дүн синтетик демо өгөгдөл.'}</Text>
      </View>
    </DriverScreen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 10 },
  hero: { padding: 20, gap: 8 },
  kicker: { color: c.lime, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  heroValue: { color: '#FFFFFF', fontSize: 38, fontWeight: '900' },
  heroSub: { color: '#C9CCC7', fontSize: 12 },
  lime: { color: c.lime, fontWeight: '900' },
  statRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, gap: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  chart: { height: 150, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  barValue: { fontSize: 9, color: c.muted },
  bar: { width: 22, borderRadius: 7, backgroundColor: c.indigo },
  barBest: { backgroundColor: c.lime, borderWidth: 1, borderColor: c.limePressed },
  barEmpty: { backgroundColor: c.line },
  barLabel: { fontSize: 11, color: c.muted, fontWeight: '700' },
  successText: { color: c.success },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginBottom: 8, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: c.line },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigoSoft },
  dayText: { fontSize: 12, fontWeight: '900', color: c.indigo },
  grow: { flex: 1 },
  muted: { color: c.muted },
  footnote: { fontSize: 11, color: c.muted, textAlign: 'center', marginTop: 8 },
});
