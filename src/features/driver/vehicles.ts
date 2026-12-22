/**
 * Cars a driver can choose from in the sign-up wizard. `seats` is how many
 * passengers fit besides the driver, which caps the seat chips.
 */
export type VehicleMake = { name: string; models: readonly { name: string; seats: number }[] };

const OTHER = 'Бусад';

export const vehicleMakes: readonly VehicleMake[] = [
  {
    name: 'Toyota',
    models: [
      { name: 'Prius', seats: 4 }, { name: 'Aqua', seats: 4 }, { name: 'Axio', seats: 4 }, { name: 'Corolla', seats: 4 },
      { name: 'Camry', seats: 4 }, { name: 'Harrier', seats: 4 }, { name: 'RAV4', seats: 4 }, { name: 'Land Cruiser', seats: 6 },
      { name: 'Alphard', seats: 6 }, { name: 'Noah', seats: 6 },
    ],
  },
  {
    name: 'Hyundai',
    models: [
      { name: 'Accent', seats: 4 }, { name: 'Elantra', seats: 4 }, { name: 'Sonata', seats: 4 }, { name: 'Tucson', seats: 4 },
      { name: 'Santa Fe', seats: 6 }, { name: 'Starex', seats: 8 },
    ],
  },
  { name: 'Kia', models: [{ name: 'Morning', seats: 4 }, { name: 'K5', seats: 4 }, { name: 'Sportage', seats: 4 }, { name: 'Carnival', seats: 7 }] },
  { name: 'Lexus', models: [{ name: 'RX', seats: 4 }, { name: 'NX', seats: 4 }, { name: 'LX', seats: 6 }] },
  { name: 'Nissan', models: [{ name: 'Leaf', seats: 4 }, { name: 'Note', seats: 4 }, { name: 'X-Trail', seats: 4 }] },
  { name: 'Honda', models: [{ name: 'Fit', seats: 4 }, { name: 'Insight', seats: 4 }, { name: 'CR-V', seats: 4 }] },
  { name: 'Mitsubishi', models: [{ name: 'Delica', seats: 7 }, { name: 'Outlander', seats: 4 }] },
  { name: OTHER, models: [{ name: OTHER, seats: 4 }] },
];

export const vehicleColors = [
  'Цагаан', 'Хар', 'Мөнгөлөг', 'Саарал', 'Цэнхэр', 'Хөх', 'Улаан', 'Ногоон', 'Шар', 'Хүрэн', 'Бор', 'Ягаан', OTHER,
] as const;
export type VehicleColor = (typeof vehicleColors)[number];

/** Swatch shown next to each colour name. */
export const colorSwatches: Record<VehicleColor, string> = {
  Цагаан: '#FFFFFF', Хар: '#111111', Мөнгөлөг: '#C9CDD2', Саарал: '#808080', Цэнхэр: '#4FA3E0', Хөх: '#1F4FA8', Улаан: '#D32F2F',
  Ногоон: '#2E7D32', Шар: '#F2C230', Хүрэн: '#6D4C41', Бор: '#A1887F', Ягаан: '#E57FB0', Бусад: '#E9E9E9',
};

export const OLDEST_YEAR = 1995;

/** Newest first, from next year's models down to OLDEST_YEAR. */
export function vehicleYears(now = new Date()): number[] {
  const years: number[] = [];
  for (let year = now.getFullYear() + 1; year >= OLDEST_YEAR; year -= 1) years.push(year);
  return years;
}

export function findMake(name: string): VehicleMake | undefined {
  return vehicleMakes.find((make) => make.name === name);
}

/** Passenger seats the chosen model can take; an unknown car gets the most a minibus allows. */
export function seatLimit(makeName: string, modelName: string): number {
  return findMake(makeName)?.models.find((model) => model.name === modelName)?.seats ?? 8;
}

export type VehicleChoice = { make: string; model: string; color: VehicleColor };

/** "Toyota Prius · Цагаан": stored in driver_kyc.vehicle_model and shown to passengers. */
export function composeVehicleModel(choice: VehicleChoice): string {
  const name = choice.make === OTHER ? choice.model : choice.model === OTHER ? choice.make : `${choice.make} ${choice.model}`;
  return `${name} · ${choice.color}`;
}

/** Reads back what composeVehicleModel wrote, so the wizard can be reopened. Older free text yields null. */
export function parseVehicleModel(value: string | null): VehicleChoice | null {
  if (!value) return null;
  const [name = '', colorText = ''] = value.split(' · ');
  const color = vehicleColors.find((item) => item === colorText);
  if (!color) return null;
  for (const make of vehicleMakes) {
    if (make.name === OTHER) continue;
    if (name === make.name) return { make: make.name, model: OTHER, color };
    const model = make.models.find((item) => name === `${make.name} ${item.name}`);
    if (model) return { make: make.name, model: model.name, color };
  }
  return { make: OTHER, model: name, color };
}

export const OTHER_VEHICLE = OTHER;
