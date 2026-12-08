export type ProfileGender = 'female' | 'male' | 'unspecified';

export type ProfileDetails = {
  fullName: string;
  phone: string;
  gender: ProfileGender;
};

export type TripRole = 'passenger' | 'driver';
export type TripStatus = 'completed' | 'cancelled';

export type TripRecord = {
  id: string;
  role: TripRole;
  from: string;
  to: string;
  dateIso: string;
  /** Passenger: fare paid. Driver: revenue received. */
  amountMnt: number;
  /** What a solo taxi would have cost the passenger. */
  taxiBenchmarkMnt: number;
  co2SavedKg: number;
  seats: number;
  counterpartName: string;
  status: TripStatus;
};

export type ProfileStats = {
  completedTrips: number;
  totalSavedMnt: number;
  totalCo2SavedKg: number;
  driverRevenueMnt: number;
};

export type ProfileView = ProfileDetails & {
  id: string;
  rating: number;
  isVerified: boolean;
};

export type ProfileSource = 'supabase' | 'demo';
