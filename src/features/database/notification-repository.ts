import { z } from 'zod';

import { supabase } from './supabase';
import { readReply } from './read';

/** Rows the database writes on booking changes (bookings_after_status). RLS: the recipient only. */
const rowSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  read_at: z.string().nullable(),
  created_at: z.string(),
});

export type AppNotification = { id: string; title: string; body: string; read: boolean; createdAt: string };

export function notificationFromRow(raw: unknown): AppNotification {
  const row = readReply(rowSchema, raw, 'Мэдэгдэл');
  return { id: row.id, title: row.title, body: row.body, read: row.read_at !== null, createdAt: row.created_at };
}

function client() {
  if (!supabase) throw new Error('Сервертэй холбогдох тохиргоо дутуу байна.');
  return supabase;
}

export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  const { data, error } = await client()
    .from('notifications')
    .select('id, title, body, read_at, created_at')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw new Error(`Мэдэгдэл уншиж чадсангүй: ${error.message}`);
  return data.map((row) => notificationFromRow(row));
}

/** Only the rows the user was shown, so one that arrives meanwhile stays unread. */
export async function markNotificationsRead(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await client().from('notifications').update({ read_at: new Date().toISOString() }).in('id', [...ids]).is('read_at', null);
  if (error) throw new Error(`Мэдэгдэл шинэчилж чадсангүй: ${error.message}`);
}
