import { z } from 'zod';

import {
  documentRowSchema, mapSubmission, reviewQueueSchema, verificationMessage, type DocumentKind, type DriverSubmission, type Submission,
} from '@/features/driver/verification';
import { readReply } from './read';
import { supabase } from './supabase';

/** Private bucket: files are only reachable through short-lived signed links. */
const BUCKET = 'driver-documents';
const LINK_SECONDS = 300;

export type DocumentPhoto = { bytes: ArrayBuffer; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };
export type DriverDocuments = Partial<Record<DocumentKind, string>>;

function client() {
  if (!supabase) throw new Error('Сервертэй холбогдох тохиргоо дутуу байна.');
  return supabase;
}

function fail(action: string, message: string): never {
  throw new Error(`${action}: ${verificationMessage(message)}`);
}

/** Signed links to one driver's current documents, by kind. RLS decides who gets any. */
export async function fetchDriverDocuments(userId: string): Promise<DriverDocuments> {
  const db = client();
  const { data, error } = await db.from('driver_documents').select('kind, path').eq('user_id', userId);
  if (error) fail('Баримт уншиж чадсангүй', error.message);
  const rows = readReply(z.array(documentRowSchema), data, 'Баримт');
  if (rows.length === 0) return {};
  const { data: links, error: linkError } = await db.storage.from(BUCKET).createSignedUrls(rows.map((row) => row.path), LINK_SECONDS);
  if (linkError) fail('Баримтын зураг нээж чадсангүй', linkError.message);
  const documents: DriverDocuments = {};
  // A file deleted after 30 days has no link, so it counts as missing.
  rows.forEach((row, index) => { if (links[index]?.signedUrl) documents[row.kind] = links[index].signedUrl; });
  return documents;
}

export async function uploadDriverDocument(userId: string, kind: DocumentKind, photo: DocumentPhoto): Promise<void> {
  const db = client();
  // Always a new name: files cannot be overwritten once an admin may have seen them.
  const path = `${userId}/${kind}-${Date.now()}.${photo.mimeType.split('/')[1]}`;
  const { error } = await db.storage.from(BUCKET).upload(path, photo.bytes, { contentType: photo.mimeType });
  if (error) fail('Зураг хадгалж чадсангүй', error.message);
  const { error: saveError } = await db.rpc('save_driver_document', { p_kind: kind, p_path: path });
  if (saveError) fail('Зураг хадгалж чадсангүй', saveError.message);
}

export async function submitDriverDocuments(input: Submission): Promise<void> {
  const { error } = await client().rpc('submit_driver_documents', {
    p_license_number: input.licenseNumber, p_license_expires_at: input.licenseExpiresAt, p_insurance_expires_at: input.insuranceExpiresAt, p_consent: true,
  });
  if (error) fail('Илгээж чадсангүй', error.message);
}

export async function fetchReviewQueue(): Promise<DriverSubmission[]> {
  const { data, error } = await client().rpc('driver_review_queue');
  if (error) fail('Жагсаалт уншиж чадсангүй', error.message);
  return readReply(reviewQueueSchema, data, 'Шалгах жагсаалт').map(mapSubmission);
}

export async function reviewDriver(submission: DriverSubmission, approve: boolean, reason: string | null): Promise<void> {
  const { error } = await client().rpc('review_driver', {
    p_user_id: submission.userId, p_submitted_at: submission.submittedAt, p_approve: approve, p_reason: reason,
  });
  if (error) fail('Шийдвэр хадгалж чадсангүй', error.message);
}

/** Deletes replaced photos and documents decided more than 30 days ago. Admins only. */
export async function deleteOldDriverFiles(): Promise<void> {
  const db = client();
  const { data, error } = await db.rpc('driver_files_to_delete');
  if (error) fail('Хуучин зураг устгаж чадсангүй', error.message);
  const paths = readReply(z.array(z.string()), data, 'Хуучин зураг');
  if (paths.length === 0) return;
  const { error: removeError } = await db.storage.from(BUCKET).remove(paths);
  if (removeError) fail('Хуучин зураг устгаж чадсангүй', removeError.message);
  const { error: forgetError } = await db.rpc('forget_deleted_driver_files');
  if (forgetError) fail('Хуучин зураг устгаж чадсангүй', forgetError.message);
}

/** The face of the driver of my accepted ride. Missing or unreadable reads as "no photo". */
export async function fetchRideDriverPhoto(bookingId: string): Promise<string | null> {
  const db = client();
  const { data: path, error } = await db.rpc('my_ride_driver_photo', { p_booking_id: bookingId });
  if (error || typeof path !== 'string') return null;
  const { data } = await db.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
  return data?.signedUrl ?? null;
}
