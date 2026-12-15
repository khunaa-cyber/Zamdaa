-- A driver's "no" and an unanswered request are not the same as the passenger
-- cancelling. New enum values must be committed before they are used, so they
-- live in their own migration.
alter type public.booking_status add value if not exists 'REJECTED';
alter type public.booking_status add value if not exists 'EXPIRED';
