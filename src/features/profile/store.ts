import { create } from 'zustand';

import { demoProfileDetails } from './fixtures';
import type { ProfileDetails } from './types';

type ProfileStore = {
  details: ProfileDetails;
  notificationsEnabled: boolean;
  updateDetails: (details: ProfileDetails) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  resetProfile: () => void;
};

export const useProfileStore = create<ProfileStore>((set) => ({
  details: demoProfileDetails,
  notificationsEnabled: true,
  updateDetails: (details) => set({ details }),
  setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
  resetProfile: () => set({ details: demoProfileDetails, notificationsEnabled: true }),
}));
