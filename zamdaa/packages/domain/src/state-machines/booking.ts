export type BookingStatus = 'REQUESTED' | 'ACCEPTED' | 'DRIVER_ARRIVING' | 'DRIVER_ARRIVED' | 'PIN_VERIFIED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';
const transitions: Record<BookingStatus, readonly BookingStatus[]> = { REQUESTED: ['ACCEPTED','REJECTED','EXPIRED','CANCELLED'], ACCEPTED: ['DRIVER_ARRIVING','CANCELLED'], DRIVER_ARRIVING: ['DRIVER_ARRIVED','CANCELLED'], DRIVER_ARRIVED: ['PIN_VERIFIED','CANCELLED'], PIN_VERIFIED: ['IN_PROGRESS','CANCELLED'], IN_PROGRESS: ['COMPLETED','CANCELLED'], COMPLETED: [], REJECTED: [], EXPIRED: [], CANCELLED: [] };
export function canTransitionBooking(from: BookingStatus, to: BookingStatus): boolean { return transitions[from].includes(to); }

export function transitionBooking(from: BookingStatus, to: BookingStatus): BookingStatus {
  if (!canTransitionBooking(from, to)) throw new Error(`Invalid booking transition: ${from} -> ${to}`);
  return to;
}

export type SeatInventory = { capacity: number; reserved: number; processedRequestIds: readonly string[] };

export function reserveSeat(inventory: SeatInventory, requestId: string): SeatInventory {
  if (!requestId.trim()) throw new Error('Request id must not be empty');
  if (!Number.isInteger(inventory.capacity) || inventory.capacity < 1) throw new Error('Capacity must be a positive integer');
  if (!Number.isInteger(inventory.reserved) || inventory.reserved < 0 || inventory.reserved > inventory.capacity) throw new Error('Reserved seats are invalid');
  if (inventory.processedRequestIds.includes(requestId)) return inventory;
  if (inventory.reserved >= inventory.capacity) throw new Error('No seats are available');
  return { ...inventory, reserved: inventory.reserved + 1, processedRequestIds: [...inventory.processedRequestIds, requestId] };
}

export type PaymentStatus = 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

export function applyPaymentCallback(current: PaymentStatus, callbackId: string, processedCallbackIds: readonly string[]): { status: PaymentStatus; processedCallbackIds: readonly string[] } {
  if (!callbackId.trim()) throw new Error('Callback id must not be empty');
  if (processedCallbackIds.includes(callbackId)) return { status: current, processedCallbackIds };
  if (current === 'REFUNDED' || current === 'PARTIALLY_REFUNDED') throw new Error('A refunded payment cannot be marked paid');
  return { status: 'PAID', processedCallbackIds: [...processedCallbackIds, callbackId] };
}
