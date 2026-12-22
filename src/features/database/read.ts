import type { z } from 'zod';

/**
 * Checks a database reply against its schema. A reply the app can't read is
 * reported in plain words to the user; zod's technical detail goes to the
 * developer console only, never onto the screen.
 */
export function readReply<Schema extends z.ZodTypeAny>(schema: Schema, value: unknown, what: string): z.infer<Schema> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  console.warn(`[database] ${what}: unexpected reply`, result.error.issues);
  throw new Error(`${what}: серверийн хариуг уншиж чадсангүй. Аппаа шинэчлээд дахин оролдоно уу.`);
}
