import { z } from 'zod';

const OptionalNullableString = (maxLen?: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    maxLen
      ? z.string().trim().max(maxLen).nullable().optional()
      : z.string().trim().nullable().optional()
  );

const OptionalEmailSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().trim().email('Invalid email address').max(150).nullable().optional()
);

export const SupplierListQuerySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  search: z.string().trim().optional(),
  is_verified: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  limit: z.coerce.number().int().positive().max(200).default(50),
});

export type SupplierListQuery = z.infer<typeof SupplierListQuerySchema>;

export const PharmacyScopeQuerySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
});

export const CreateSupplierSchema = z
  .object({
    pharmacy_id: z.coerce.number().int().positive().optional(),
    store_id: z.coerce.number().int().positive().optional(),
    name: z.string().trim().min(2, 'Supplier name must be at least 2 characters').max(150).optional(),
    supplier_name: z.string().trim().min(2).max(150).optional(),
    full_name: z.string().trim().min(2).max(150).optional(),
    company_name: z.string().trim().min(2, 'Company name is required').max(150),
    trade_license: OptionalNullableString(100),
    drug_licence: OptionalNullableString(100),
    drug_license: OptionalNullableString(100),
    business_address: z.string().trim().min(2).optional(),
    physical_location: z.string().trim().min(2).optional(),
    percentage: z.coerce
      .number()
      .min(0, 'Percentage must be between 0 and 100')
      .max(100, 'Percentage must be between 0 and 100')
      .default(0),
    is_verified: z.boolean().optional().default(false),
    phone: OptionalNullableString(20),
    email: OptionalEmailSchema,
  })
  .refine(
    (data) => Boolean(data.name || data.supplier_name || data.full_name),
    {
      message: 'Supplier name (name / supplier_name) is required',
      path: ['name'],
    }
  )
  .refine(
    (data) => Boolean(data.business_address || data.physical_location),
    {
      message: 'Physical location (physical_location / business_address) is required',
      path: ['physical_location'],
    }
  );

export type CreateSupplierInput = z.infer<typeof CreateSupplierSchema>;

export const UpdateSupplierSchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(150).optional(),
  supplier_name: z.string().trim().min(2).max(150).optional(),
  full_name: z.string().trim().min(2).max(150).optional(),
  company_name: z.string().trim().min(2).max(150).optional(),
  trade_license: OptionalNullableString(100),
  drug_licence: OptionalNullableString(100),
  drug_license: OptionalNullableString(100),
  business_address: z.string().trim().min(2).optional(),
  physical_location: z.string().trim().min(2).optional(),
  percentage: z.coerce.number().min(0).max(100).optional(),
  is_verified: z.boolean().optional(),
  phone: OptionalNullableString(20),
  email: OptionalEmailSchema,
});

export type UpdateSupplierInput = z.infer<typeof UpdateSupplierSchema>;
