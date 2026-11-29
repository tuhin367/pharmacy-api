import { z } from 'zod';

const IsoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const UsDateRegex = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const MonthRegex = /^\d{4}-\d{2}$/;

/**
 * Normalizes YYYY-MM-DD or MM/DD/YYYY into YYYY-MM-DD (defaults to today)
 */
export function normalizeDateString(raw?: string): string {
  if (!raw || raw.trim() === '') {
    return new Date().toISOString().slice(0, 10);
  }
  const trimmed = raw.trim();
  if (IsoDateRegex.test(trimmed)) {
    return trimmed;
  }
  const usMatch = trimmed.match(UsDateRegex);
  if (usMatch) {
    const [, mm, dd, yyyy] = usMatch;
    return `${yyyy}-${mm}-${dd}`;
  }
  throw new Error(`Invalid date '${raw}'. Use YYYY-MM-DD or MM/DD/YYYY.`);
}

const DateInputSchema = z
  .string()
  .trim()
  .refine((val) => IsoDateRegex.test(val) || UsDateRegex.test(val), {
    message: 'date must be in YYYY-MM-DD or MM/DD/YYYY format',
  });

export const StaffListQuerySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  date: DateInputSchema.optional(),
  month: z.string().trim().regex(MonthRegex, 'month must be YYYY-MM').optional(),
  employment_status: z.enum(['Active', 'Inactive']).optional(),
  include_owner: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional()
    .default(false),
  search: z.string().trim().optional(),
  limit: z.coerce.number().int().positive().max(200).default(50),
});

export type StaffListQuery = z.infer<typeof StaffListQuerySchema>;

export const StaffDetailsQuerySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  month: z.string().trim().regex(MonthRegex, 'month must be YYYY-MM').optional(),
});

export type StaffDetailsQuery = z.infer<typeof StaffDetailsQuerySchema>;

export const AttendanceStatusInputSchema = z
  .enum(['Attend', 'Absent', 'attend', 'absent', 'Present', 'present'])
  .transform((val) => {
    const lower = val.toLowerCase();
    return lower === 'absent' ? ('Absent' as const) : ('Attend' as const);
  });

export const MarkAttendanceBodySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  worker_id: z.coerce.number().int().positive('worker_id must be a positive integer'),
  status: AttendanceStatusInputSchema,
  date: DateInputSchema.optional(),
  attendance_date: DateInputSchema.optional(),
  notes: z.string().trim().nullable().optional(),
});

export type MarkAttendanceBody = z.infer<typeof MarkAttendanceBodySchema>;

export const ButtonAttendanceBodySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  date: DateInputSchema.optional(),
  attendance_date: DateInputSchema.optional(),
  notes: z.string().trim().nullable().optional(),
});

export type ButtonAttendanceBody = z.infer<typeof ButtonAttendanceBodySchema>;
