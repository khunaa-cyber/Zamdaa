import { create } from 'zustand';

import type { ProfileDetails } from './types';

type ProfileStore = {
  /** Local, unsynced edits. Writing to Supabase needs auth, which demo mode does not have. */
  localEdits: ProfileDetails | null;
  notificationsEnabled: boolean;
  updateDetails: (details: ProfileDetails) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  resetProfile: () => void;
};

export const useProfileStore = create<ProfileStore>((set) => ({
  localEdits: null,
  notificationsEnabled: true,
  updateDetails: (localEdits) => set({ localEdits }),
  setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
  resetProfile: () => set({ localEdits: null, notificationsEnabled: true }),
}));
