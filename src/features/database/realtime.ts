import { supabase } from './supabase';

/**
 * Calls `onChange` whenever a visible `bookings` row changes. RLS decides which
 * rows a user hears about, so a driver only gets their own routes' bookings and
 * a passenger only their own. Polling stays on as a fallback.
 */
export function subscribeToBookings(onChange: () => void, filter?: string): () => void {
  const db = supabase;
  if (!db) return () => undefined;
  const channel = db
    .channel(`bookings:${filter ?? 'mine'}:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', ...(filter ? { filter } : {}) }, () => onChange())
    .subscribe();
  return () => {
    void db.removeChannel(channel);
  };
}

/** Closes unanswered requests past their deadline and rides abandoned for 12 hours (server function). */
export async function expireStaleRequests(): Promise<void> {
  if (!supabase) return;
  await supabase.rpc('expire_stale_requests');
}
