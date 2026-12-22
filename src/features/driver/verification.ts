import { z } from 'zod';

/** The photos an admin compares before a driver may carry passengers. Same list as driver_documents.kind. */
export const documentKinds = ['face', 'vehicle_photo', 'license', 'vehicle_certificate', 'insurance'] as const;
/** Taken in the wizard's first two steps; the rest on the papers step. */
export const wizardDocumentKinds = ['face', 'vehicle_photo'] as const satisfies readonly DocumentKind[];
export const paperDocumentKinds = ['license', 'vehicle_certificate', 'insurance'] as const satisfies readonly DocumentKind[];
export type DocumentKind = (typeof documentKinds)[number];

export const documentText: Record<DocumentKind, { title: string; hint: string }> = {
  license: { title: 'Жолооны үнэмлэх', hint: 'Нэр, зураг, хугацаа нь тод харагдсан байх' },
  vehicle_certificate: { title: 'Тээврийн хэрэгслийн гэрчилгээ', hint: 'Улсын дугаар нь тод харагдсан байх' },
  insurance: { title: 'Жолоочийн хариуцлагын даатгал', hint: 'Дуусах хугацаа нь харагдсан байх' },
  face: { title: 'Таны царай', hint: 'Нүүрээ ил гаргаж яг одоо зургаа авна. Захиалга баталсан зорчигчид харагдана' },
  vehicle_photo: { title: 'Машины зураг', hint: 'Гаднаас нь, улсын дугаар нь харагдахаар' },
};

export type ReviewStatus = 'incomplete' | 'submitted' | 'approved' | 'rejected' | 'expired';

export const reviewText: Record<ReviewStatus, { label: string; detail: string }> = {
  incomplete: { label: 'Баримт дутуу', detail: 'Чиглэл нийтлэхийн тулд баримтаа оруулж илгээнэ үү.' },
  submitted: { label: 'Шалгагдаж байна', detail: 'Баримтыг тань шалгаж байна. Хариуг мэдэгдлээр илгээнэ.' },
  approved: { label: 'Баталгаажсан', detail: 'Та чиглэл нийтэлж, зорчигч авч болно. Нэр, машин эсвэл баримтаа солибол дахин шалгана.' },
  rejected: { label: 'Буцаагдсан', detail: 'Доорх шалтгааныг засаад дахин илгээнэ үү.' },
  expired: { label: 'Хугацаа дууссан', detail: 'Шинэ баримтаа оруулаад дахин илгээнэ үү.' },
};

/** Today in Ulaanbaatar as YYYY-MM-DD, the way the database compares expiry dates. */
export function todayInUlaanbaatar(now = new Date()): string {
  return new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

/** Accepts 2027-05-31, 2027.05.31, 2027/5/31 and 20270531; null when it is not a real day. */
export function parseDay(value: string): string | null {
  const match = /^(\d{4})[-./\s]?(\d{1,2})[-./\s]?(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const day = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : null;
}

export type SubmissionInput = { licenseNumber: string; licenseExpiresAt: string; insuranceExpiresAt: string; consent: boolean; uploaded: readonly DocumentKind[] };
export type SubmissionErrors = Partial<Record<'licenseNumber' | 'licenseExpiresAt' | 'insuranceExpiresAt' | 'consent' | 'documents', string>>;
export type Submission = { licenseNumber: string; licenseExpiresAt: string; insuranceExpiresAt: string };

/** "ab 123456" → "AB123456", the way submit_driver_documents() stores it. */
export function normalizeLicenseNumber(value: string): string {
  return value.replace(/\s/g, '').toUpperCase();
}

export function validateSubmission(input: SubmissionInput, today = todayInUlaanbaatar()):
  | { ok: true; value: Submission }
  | { ok: false; errors: SubmissionErrors } {
  const errors: SubmissionErrors = {};
  const licenseNumber = normalizeLicenseNumber(input.licenseNumber);
  if (!/^[0-9A-ZА-ЯӨҮЁ]{5,20}$/.test(licenseNumber)) errors.licenseNumber = 'Үнэмлэхийн дугаараа бичнэ үү (5–20 үсэг, тоо).';
  const days = { licenseExpiresAt: parseDay(input.licenseExpiresAt), insuranceExpiresAt: parseDay(input.insuranceExpiresAt) };
  for (const field of ['licenseExpiresAt', 'insuranceExpiresAt'] as const) {
    const day = days[field];
    if (!day) errors[field] = 'Огноог он-сар-өдөр гэж бичнэ үү (жишээ: 2028-05-31).';
    else if (day < today) errors[field] = 'Хугацаа нь дууссан байна.';
  }
  const missing = documentKinds.filter((kind) => !input.uploaded.includes(kind));
  if (missing.length) errors.documents = `Дутуу зураг: ${missing.map((kind) => documentText[kind].title).join(', ')}.`;
  if (!input.consent) errors.consent = 'Баримт шалгуулахын тулд зөвшөөрлөө өгнө үү.';
  if (Object.keys(errors).length || !days.licenseExpiresAt || !days.insuranceExpiresAt) return { ok: false, errors };
  return { ok: true, value: { licenseNumber, licenseExpiresAt: days.licenseExpiresAt, insuranceExpiresAt: days.insuranceExpiresAt } };
}

/** Database refusals (raise exception '…') in plain words. */
const messages: Record<string, string> = {
  'Register a car first': 'Эхлээд машинаа бүртгүүлнэ үү.',
  'File not found': 'Зураг хадгалагдсангүй. Дахин оруулна уу.',
  'Already submitted': 'Баримт аль хэдийн илгээгдсэн байна.',
  'Consent required': 'Баримт шалгуулахын тулд зөвшөөрлөө өгнө үү.',
  'Document expired': 'Баримтын хугацаа дууссан байна.',
  'Documents missing': 'Бүх зургаа оруулаагүй байна.',
  'Details missing': 'Овог, нэр, төрсөн огноогоо эхний алхамд бөглөнө үү.',
  'Invalid licence number': 'Үнэмлэхийн дугаар буруу байна.',
  'Admins only': 'Энэ хэсгийг зөвхөн админ нээнэ.',
  'Reason required': 'Буцаах шалтгаанаа бичнэ үү.',
  'Submission changed': 'Жолооч баримтаа өөрчилсөн байна. Жагсаалтыг шинэчлээд дахин шалгана уу.',
  'Plate already approved': 'Энэ улсын дугаараар өөр жолооч баталгаажсан байна.',
};

export function verificationMessage(message: string): string {
  return messages[message] ?? message;
}

export const documentRowSchema = z.object({ kind: z.enum(documentKinds), path: z.string() });

const queueRowSchema = z.object({
  user_id: z.string(),
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
  last_name: z.string().nullable(),
  first_name: z.string().nullable(),
  birth_date: z.string().nullable(),
  gender: z.string().nullable(),
  license_number: z.string().nullable(),
  vehicle_model: z.string().nullable(),
  vehicle_year: z.number().nullable(),
  vehicle_plate: z.string().nullable(),
  vehicle_seats: z.number().nullable(),
  license_expires_at: z.string().nullable(),
  insurance_expires_at: z.string().nullable(),
  submitted_at: z.string(),
  same_plate_count: z.number(),
});
export const reviewQueueSchema = z.array(queueRowSchema);

export type DriverSubmission = {
  userId: string;
  fullName: string;
  phone: string;
  lastName: string;
  firstName: string;
  birthDate: string;
  gender: 'female' | 'male' | null;
  licenseNumber: string;
  vehicleModel: string;
  vehicleYear: number | null;
  vehiclePlate: string;
  seats: number | null;
  licenseExpiresAt: string;
  insuranceExpiresAt: string;
  /** Sent back unchanged with the decision, so the database can tell which submission was checked. */
  submittedAt: string;
  samePlateCount: number;
};

export function mapSubmission(row: z.infer<typeof queueRowSchema>): DriverSubmission {
  return {
    userId: row.user_id,
    fullName: row.full_name?.trim() || 'Нэргүй',
    phone: row.phone ?? '',
    lastName: row.last_name ?? '',
    firstName: row.first_name ?? '',
    birthDate: row.birth_date ?? '',
    gender: row.gender === 'female' || row.gender === 'male' ? row.gender : null,
    licenseNumber: row.license_number ?? '',
    vehicleModel: row.vehicle_model ?? '',
    vehicleYear: row.vehicle_year,
    vehiclePlate: row.vehicle_plate ?? '',
    seats: row.vehicle_seats,
    licenseExpiresAt: row.license_expires_at ?? '',
    insuranceExpiresAt: row.insurance_expires_at ?? '',
    submittedAt: row.submitted_at,
    samePlateCount: row.same_plate_count,
  };
}
