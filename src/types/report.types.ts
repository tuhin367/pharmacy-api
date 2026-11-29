import { z } from 'zod';

const DateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const DateRangePresetSchema = z.enum([
  'this_month',
  'last_month',
  'last_90_days',
  'all_time',
]);

export const ExpirePresetSchema = z.enum([
  'next_90_days',
  'this_month',
  'last_month',
  'all_batches',
]);

const BaseReportQueryFields = {
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  start_date: z.string().trim().regex(DateRegex, 'start_date must be YYYY-MM-DD').optional(),
  end_date: z.string().trim().regex(DateRegex, 'end_date must be YYYY-MM-DD').optional(),
};

export const SalesReportQuerySchema = z.object({
  ...BaseReportQueryFields,
  preset: DateRangePresetSchema.optional(),
});
export type SalesReportQuery = z.infer<typeof SalesReportQuerySchema>;

export const ExpireReportQuerySchema = z.object({
  ...BaseReportQueryFields,
  preset: ExpirePresetSchema.optional(),
  include_zero_stock: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional()
    .default(false),
});
export type ExpireReportQuery = z.infer<typeof ExpireReportQuerySchema>;

export const StockReportQuerySchema = z.object({
  ...BaseReportQueryFields,
  preset: DateRangePresetSchema.optional(),
  low_stock_threshold: z.coerce.number().int().nonnegative().max(10000).default(5),
});
export type StockReportQuery = z.infer<typeof StockReportQuerySchema>;

export const DemandingReportQuerySchema = z.object({
  ...BaseReportQueryFields,
  preset: DateRangePresetSchema.optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type DemandingReportQuery = z.infer<typeof DemandingReportQuerySchema>;
