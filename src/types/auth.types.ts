import { z } from 'zod';

const OptionalEmailSchema = z
  .preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().email('Invalid email address').max(150).nullable().optional()
  );

const OptionalNullableString = (maxLen?: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    maxLen
      ? z.string().trim().max(maxLen).nullable().optional()
      : z.string().trim().nullable().optional()
  );

export const RegisterOwnerSchema = z
  .object({
    account_type: z.literal('pharmacy_owner').optional().default('pharmacy_owner'),
    pharmacy_name: z.string().trim().min(2, 'Pharmacy / Store Name is required').max(150),
    license_number: OptionalNullableString(100),
    address: z.string().trim().min(3, 'Store Address is required'),
    latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
    longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
    full_name: z.string().trim().min(2, 'Full Name is required').max(150),
    phone: z.string().trim().min(6, 'Mobile Phone Number is required').max(20),
    email: OptionalEmailSchema,
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirm_password: z.string().optional(),
  })
  .refine(
    (data) => data.confirm_password === undefined || data.password === data.confirm_password,
    {
      message: 'Passwords do not match',
      path: ['confirm_password'],
    }
  );

export type RegisterOwnerInput = z.infer<typeof RegisterOwnerSchema>;

export const RegisterUserSchema = z
  .object({
    account_type: z.literal('user').optional().default('user'),
    full_name: z.string().trim().min(2, 'Full Name is required').max(150),
    phone: z.string().trim().min(6, 'Mobile Phone Number is required').max(20),
    email: OptionalEmailSchema,
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirm_password: z.string().optional(),
    designation: z
      .enum(['Staff', 'Customer', 'staff', 'customer'])
      .transform((val) => (val.toLowerCase() === 'staff' ? 'Staff' : 'Customer')),
    store_id: z.coerce.number().int().positive().optional(),
    pharmacy_id: z.coerce.number().int().positive().optional(),
    date_of_birth: z
      .preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
        z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'date_of_birth must be YYYY-MM-DD').nullable().optional()
      ),
    default_address: OptionalNullableString(),
  })
  .refine(
    (data) => data.confirm_password === undefined || data.password === data.confirm_password,
    {
      message: 'Passwords do not match',
      path: ['confirm_password'],
    }
  )
  .refine(
    (data) => {
      if (data.designation === 'Staff') {
        return data.store_id !== undefined || data.pharmacy_id !== undefined;
      }
      return true;
    },
    {
      message: 'Store ID (store_id or pharmacy_id) is required for Staff accounts',
      path: ['store_id'],
    }
  );

export type RegisterUserInput = z.infer<typeof RegisterUserSchema>;

export const LoginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    phone: z.string().trim().min(1).optional(),
    email: z.string().trim().min(1).optional(),
    password: z.string().min(1, 'Password is required'),
  })
  .refine(
    (data) => Boolean(data.identifier || data.phone || data.email),
    {
      message: 'Mobile phone or email (identifier) is required',
      path: ['identifier'],
    }
  );

export type LoginInput = z.infer<typeof LoginSchema>;

export interface JwtUserPayload {
  user_id: number;
  role: 'pharmacy_owner' | 'staff' | 'customer' | 'user';
  designation: string | null;
  pharmacy_id: number | null;
  worker_id: number | null;
  customer_id: number | null;
}
