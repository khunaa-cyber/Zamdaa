import '@/features/database/auth-storage';

import { z } from 'zod';
import { create } from 'zustand';

import { MAX_SAVED_ROUTES, reminderOptions, type ReminderMinutes, type SavedRoute, type SavedRouteDraft } from './saved-routes';

/**
 * Saved routes live on this device (localStorage: the browser's on web,
 * expo-sqlite's on iOS/Android), like the reminders they drive.
 */
const STORAGE_KEY = 'zamdaa.saved-routes.v1';

const placeSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string(),
  location: z.object({ latitude: z.number(), longitude: z.number() }),
});
const routeSchema = z.object({
  id: z.string(),
  pickup: placeSchema,
  destination: placeSchema,
  time: z.string().regex(/^\d{2}:\d{2}$/),
  days: z.array(z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6), z.literal(7)])),
  remindMinutes: z.number().refine((value): value is ReminderMinutes => (reminderOptions as readonly number[]).includes(value)),
});

// Storage can be missing (server rendering, tests) or blocked (private browsing); the list then lasts for the session.
function load(): SavedRoute[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const parsed = z.array(routeSchema).safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'));
    return parsed.success ? (parsed.data as SavedRoute[]) : [];
  } catch {
    return [];
  }
}

function save(routes: readonly SavedRoute[]): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(routes));
  } catch {
    // Not saved: the list still works until the app closes.
  }
}

const newId = () => `route-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

type SavedRoutesStore = {
  routes: SavedRoute[];
  /** Returns the saved route, or null when the list is full. */
  add: (draft: SavedRouteDraft) => SavedRoute | null;
  update: (id: string, draft: SavedRouteDraft) => SavedRoute | null;
  remove: (id: string) => void;
};

export const useSavedRoutesStore = create<SavedRoutesStore>((set, get) => ({
  routes: load(),
  add: (draft) => {
    if (get().routes.length >= MAX_SAVED_ROUTES) return null;
    const route: SavedRoute = { ...draft, days: [...draft.days].sort((a, b) => a - b), id: newId() };
    const routes = [...get().routes, route];
    set({ routes });
    save(routes);
    return route;
  },
  update: (id, draft) => {
    if (!get().routes.some((route) => route.id === id)) return null;
    const route: SavedRoute = { ...draft, days: [...draft.days].sort((a, b) => a - b), id };
    const routes = get().routes.map((item) => (item.id === id ? route : item));
    set({ routes });
    save(routes);
    return route;
  },
  remove: (id) => {
    const routes = get().routes.filter((route) => route.id !== id);
    set({ routes });
    save(routes);
  },
}));
