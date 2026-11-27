import { z } from 'zod';

const DateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

export const InventoryUpdateSchema = z
  .object({
    pharmacy_id: z.coerce.number().int().positive().optional(),
    worker_id: z.coerce.number().int().positive().optional(),
    med_id: z.coerce.number().int().positive().optional(),
    medicine_name: z.string().trim().min(1).optional(),
    supplier_id: z.coerce.number().int().positive().optional(),
    supplier_name: z.string().trim().min(1).optional(),
    batch_number: z.string().trim().min(1, 'batch_number is required').max(100),
    quantity: z.coerce.number().int().positive('quantity must be greater than 0'),
    expiry_date: z.string().trim().regex(DateOnlyRegex, 'expiry_date must be in YYYY-MM-DD format'),
    manufacturing_date: z
      .string()
      .trim()
      .regex(DateOnlyRegex, 'manufacturing_date must be in YYYY-MM-DD format')
      .nullable()
      .optional(),
    purchase_date: z.string().trim().optional(),
    purchase_price: z.coerce.number().nonnegative('purchase_price must be >= 0'),
    selling_price: z.coerce.number().nonnegative('selling_price must be >= 0').optional(),
    selling_discount: z.coerce.number().nonnegative('selling_discount must be >= 0').optional(),
    invoice_number: z.string().trim().max(100).nullable().optional(),
    payment_status: z.enum(['Paid', 'Pending', 'Partial']).default('Paid'),
    notes: z.string().trim().nullable().optional(),
  })
  .refine((data) => data.med_id !== undefined || data.medicine_name !== undefined, {
    message: 'Either med_id or medicine_name is required',
    path: ['medicine_name'],
  })
  .refine((data) => data.supplier_id !== undefined || data.supplier_name !== undefined, {
    message: 'Either supplier_id or supplier_name is required',
    path: ['supplier_name'],
  })
  .refine((data) => data.pharmacy_id !== undefined || data.worker_id !== undefined, {
    message: 'Either pharmacy_id or worker_id is required',
    path: ['pharmacy_id'],
  });

export type InventoryUpdateInput = z.infer<typeof InventoryUpdateSchema>;

export const BatchStockAdjustSchema = z.object({
  operation: z.enum(['add', 'deduct', 'set']).default('set'),
  quantity: z.coerce.number().int().nonnegative('quantity must be >= 0'),
  purchase_price: z.coerce.number().nonnegative('purchase_price must be >= 0').optional(),
  selling_price: z.coerce.number().nonnegative('selling_price must be >= 0').optional(),
  expiry_date: z
    .string()
    .trim()
    .regex(DateOnlyRegex, 'expiry_date must be in YYYY-MM-DD format')
    .optional(),
  user_id: z.coerce.number().int().positive().optional(),
});

export type BatchStockAdjustInput = z.infer<typeof BatchStockAdjustSchema>;

export const InventoryListQuerySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  med_id: z.coerce.number().int().positive().optional(),
  batch_number: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().positive().max(200).default(50),
});

export type InventoryListQuery = z.infer<typeof InventoryListQuerySchema>;
