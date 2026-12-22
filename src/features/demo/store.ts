import { create } from 'zustand';

import type { BookingStatus } from '@domain/state-machines/booking';
import type { DemoPaymentMethod, ImpactAnswer } from './fixtures';
import type { DriverSummary } from '@/features/drivers/types';
import type { PlaceSuggestion, RouteDetails } from '@/features/maps/types';

type DemoStore = {
  role: 'passenger' | 'driver';
  pickup: string;
  destination: string;
  departureTime: string;
  pickupPlace: PlaceSuggestion | null;
  destinationPlace: PlaceSuggestion | null;
  routeDetails: RouteDetails | null;
  demoMode: boolean;
  womenOnly: boolean;
  selectedDriver: DriverSummary | null;
  /** The fare the database settled for a live booking; null in the demo flow. */
  settledFareMnt: number | null;
  bookingStatus: BookingStatus;
  paymentMethod: DemoPaymentMethod;
  paymentCompleted: boolean;
  impactAnswer: ImpactAnswer | null;
  driverApproved: boolean;
  setRole: (role: 'passenger' | 'driver') => void;
  setRoute: (
    pickup: string,
    destination: string,
    departureTime: string,
    pickupPlace?: PlaceSuggestion | null,
    destinationPlace?: PlaceSuggestion | null,
    routeDetails?: RouteDetails | null,
  ) => void;
  setPickupPlace: (place: PlaceSuggestion) => void;
  setDestinationPlace: (place: PlaceSuggestion | null) => void;
  setWomenOnly: (enabled: boolean) => void;
  selectDriver: (driver: DriverSummary) => void;
  setBookingStatus: (status: BookingStatus) => void;
  setPaymentMethod: (method: DemoPaymentMethod) => void;
  completePayment: () => void;
  setImpactAnswer: (answer: ImpactAnswer) => void;
  setDriverApproved: (approved: boolean) => void;
  /** Clears the finished booking so the next search starts clean. */
  resetTrip: () => void;
  resetDemo: () => void;
};

export const useDemoStore = create<DemoStore>((set) => ({
  role: 'passenger',
  pickup: '3-р хороолол, 14-р байр',
  destination: 'Эрдэнэ хотхон',
  departureTime: '09:40',
  pickupPlace: null,
  destinationPlace: null,
  routeDetails: null,
  demoMode: true,
  womenOnly: false,
  selectedDriver: null,
  settledFareMnt: null,
  bookingStatus: 'REQUESTED',
  paymentMethod: 'qpay',
  paymentCompleted: false,
  impactAnswer: null,
  driverApproved: false,
  setRole: (role) => set({ role }),
  setRoute: (pickup, destination, departureTime, pickupPlace = null, destinationPlace = null, routeDetails = null) =>
    set({ pickup, destination, departureTime, pickupPlace, destinationPlace, routeDetails }),
  setPickupPlace: (pickupPlace) => set({ pickupPlace, pickup: pickupPlace.name }),
  setDestinationPlace: (destinationPlace) => set({ destinationPlace, destination: destinationPlace?.name ?? '' }),
  setWomenOnly: (womenOnly) => set({ womenOnly }),
  selectDriver: (selectedDriver) =>
    set({ selectedDriver, settledFareMnt: null, bookingStatus: 'ACCEPTED' }),
  setBookingStatus: (bookingStatus) => set({ bookingStatus }),
  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
  completePayment: () => set({ paymentCompleted: true, bookingStatus: 'COMPLETED' }),
  setImpactAnswer: (impactAnswer) => set({ impactAnswer }),
  setDriverApproved: (driverApproved) => set({ driverApproved }),
  resetTrip: () =>
    set({
      selectedDriver: null,
      settledFareMnt: null,
      bookingStatus: 'REQUESTED',
      paymentCompleted: false,
      impactAnswer: null,
    }),
  resetDemo: () =>
    set({
      role: 'passenger',
      selectedDriver: null,
      settledFareMnt: null,
      bookingStatus: 'REQUESTED',
      paymentMethod: 'qpay',
      paymentCompleted: false,
      impactAnswer: null,
      driverApproved: false,
      womenOnly: false,
      pickupPlace: null,
      destinationPlace: null,
      routeDetails: null,
    }),
}));
