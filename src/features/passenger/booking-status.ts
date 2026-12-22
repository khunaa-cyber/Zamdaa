import type { CancelReason } from '@/features/database/booking-repository';
import type { BookingStatus } from '@/features/database/driver-repository';

/** How long an ended request stays on the home screen, so the passenger sees what happened. */
export const ENDED_VISIBLE_MS = 30 * 60_000;

export type StatusCard = {
  tone: 'waiting' | 'good' | 'ended';
  title: string;
  detail: string;
  /** open: go to the ride; search: look for another driver. */
  action: 'open' | 'search';
  actionLabel: string;
};

type BookingLike = { status: BookingStatus; cancelReason: CancelReason | null; updatedAt: string; expiresAt: string | null; route: { driverName: string } | null };

/**
 * What the home screen says about the passenger's latest booking, always with
 * a next step. Null when there is nothing to tell: no booking, a finished
 * ride, or an ended request older than ENDED_VISIBLE_MS.
 */
export function bookingStatusCard(booking: BookingLike | null, now = Date.now()): StatusCard | null {
  if (!booking) return null;
  const driver = booking.route?.driverName ?? 'Жолооч';
  switch (booking.status) {
    case 'REQUESTED': {
      const seconds = booking.expiresAt ? Math.max(0, Math.ceil((Date.parse(booking.expiresAt) - now) / 1000)) : null;
      const left = seconds === null ? '' : ` · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} үлдсэн`;
      return { tone: 'waiting', title: 'Жолоочийн хариуг хүлээж байна', detail: `${driver}${left}`, action: 'open', actionLabel: 'Хүсэлтээ харах' };
    }
    case 'ACCEPTED':
      return { tone: 'good', title: 'Жолооч зөвшөөрлөө', detail: `${driver} · суух цэг рүүгээ очоорой`, action: 'open', actionLabel: 'Суух код, машин харах' };
    case 'IN_PROGRESS':
      return { tone: 'good', title: 'Аялж байна', detail: driver, action: 'open', actionLabel: 'Аяллаа харах' };
    case 'COMPLETED':
      return null;
    default: {
      if (now - Date.parse(booking.updatedAt) > ENDED_VISIBLE_MS) return null;
      const title = booking.status === 'REJECTED' ? 'Жолооч татгалзлаа'
        : booking.status === 'EXPIRED' ? 'Жолоочоос хариу ирсэнгүй'
        : booking.cancelReason === 'passenger' ? 'Та захиалгаа цуцаллаа'
        : booking.cancelReason === 'no_show' ? 'Жолооч таныг ирээгүй гэж тэмдэглэлээ'
        : booking.cancelReason === 'abandoned' ? 'Захиалга автоматаар хаагдлаа'
        : 'Жолооч захиалгыг цуцаллаа';
      return { tone: 'ended', title, detail: `${driver} · төлбөр авахгүй`, action: 'search', actionLabel: 'Өөр жолооч хайх' };
    }
  }
}
