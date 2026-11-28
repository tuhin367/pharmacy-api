import { z } from 'zod';

export const BillLineItemSchema = z
  .object({
    batch_id: z.coerce.number().int().positive().optional(),
    med_id: z.coerce.number().int().positive().optional(),
    medicine_name: z.string().trim().min(1).optional(),
    quantity: z.coerce.number().int().positive('quantity must be greater than 0'),
    unit_selling_price: z.coerce.number().nonnegative('unit_selling_price must be >= 0').optional(),
  })
  .refine(
    (item) =>
      item.batch_id !== undefined ||
      item.med_id !== undefined ||
      item.medicine_name !== undefined,
    {
      message: 'Each item must specify batch_id, med_id, or medicine_name',
      path: ['medicine_name'],
    }
  );

export type BillLineItemInput = z.infer<typeof BillLineItemSchema>;

export const GenerateBillSchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  worker_id: z.coerce.number().int().positive().optional(),
  customer_id: z.coerce.number().int().positive().nullable().optional(),
  customer_phone: z.string().trim().min(6).max(20).optional(),
  bill_number: z.string().trim().min(1).max(100).optional(),
  discount: z.coerce.number().nonnegative('discount must be >= 0').default(0),
  payment_method: z.string().trim().max(30).nullable().optional().default('Cash'),
  payment_status: z.enum(['Paid', 'Pending', 'Refunded']).default('Paid'),
  bill_status: z.enum(['Completed', 'Cancelled']).default('Completed'),
  items: z.array(BillLineItemSchema).min(1, 'At least one medicine item is required to generate a bill'),
});

export type GenerateBillInput = z.infer<typeof GenerateBillSchema>;

export const BillListQuerySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  bill_status: z.enum(['Completed', 'Cancelled']).optional(),
  payment_status: z.enum(['Paid', 'Pending', 'Refunded']).optional(),
  customer_id: z.coerce.number().int().positive().optional(),
  from_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'from_date must be YYYY-MM-DD')
    .optional(),
  to_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'to_date must be YYYY-MM-DD')
    .optional(),
  limit: z.coerce.number().int().positive().max(200).default(50),
});

export type BillListQuery = z.infer<typeof BillListQuerySchema>;

export const BillPharmacyScopeSchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
});
