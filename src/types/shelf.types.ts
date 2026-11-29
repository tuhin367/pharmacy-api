import { z } from 'zod';

const OptionalNullableString = (maxLen?: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    maxLen
      ? z.string().trim().max(maxLen).nullable().optional()
      : z.string().trim().nullable().optional()
  );

const CoercedCoordString = (fieldLabel: string) =>
  z.preprocess(
    (val) => (typeof val === 'number' ? String(val) : val),
    z.string().trim().min(1, `${fieldLabel} is required`).max(50)
  );

const OptionalCoordString = z.preprocess(
  (val) => (typeof val === 'number' ? String(val) : val),
  z.string().trim().min(1).max(50).optional()
);

const MedicineRefObjectSchema = z
  .object({
    med_id: z.coerce.number().int().positive().optional(),
    medicine_name: z.string().trim().min(1).optional(),
  })
  .refine((m) => m.med_id !== undefined || m.medicine_name !== undefined, {
    message: 'Each medicine item must include med_id or medicine_name',
  });

export const MedicineAssignEntrySchema = z.union([
  z.coerce.number().int().positive(),
  z.string().trim().min(1),
  MedicineRefObjectSchema,
]);

export type MedicineAssignEntry = z.infer<typeof MedicineAssignEntrySchema>;

export const SaveShelfLocationSchema = z
  .object({
    pharmacy_id: z.coerce.number().int().positive().optional(),
    store_id: z.coerce.number().int().positive().optional(),
    shelf_id: z.coerce.number().int().positive().optional(),
    name: z.string().trim().min(1).max(150).optional(),
    shelf_name: z.string().trim().min(1).max(150).optional(),
    row_number: CoercedCoordString('row_number'),
    column_number: CoercedCoordString('column_number'),
    shelf_number: CoercedCoordString('shelf_number'),
    category_id: z.coerce.number().int().positive().nullable().optional(),
    category: OptionalNullableString(100),
    catagory: OptionalNullableString(100),
    category_name: OptionalNullableString(100),
    capacity: z.preprocess(
      (val) => (val === '' || val === null ? null : val),
      z.coerce.number().int().nonnegative('capacity must be >= 0').nullable().optional()
    ),
    medicines: z.array(MedicineAssignEntrySchema).optional(),
    medicine_assign: MedicineAssignEntrySchema.optional(),
    med_id: z.coerce.number().int().positive().optional(),
    medicine_name: z.string().trim().min(1).optional(),
    replace_medicines: z.boolean().optional().default(false),
  })
  .refine((d) => Boolean(d.name || d.shelf_name), {
    message: 'Shelf name (name or shelf_name) is required',
    path: ['name'],
  });

export type SaveShelfLocationInput = z.infer<typeof SaveShelfLocationSchema>;

export const UpdateShelfByIdSchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(1).max(150).optional(),
  shelf_name: z.string().trim().min(1).max(150).optional(),
  row_number: OptionalCoordString,
  column_number: OptionalCoordString,
  shelf_number: OptionalCoordString,
  category_id: z.coerce.number().int().positive().nullable().optional(),
  category: OptionalNullableString(100),
  catagory: OptionalNullableString(100),
  category_name: OptionalNullableString(100),
  capacity: z.preprocess(
    (val) => (val === '' || val === null ? null : val),
    z.coerce.number().int().nonnegative('capacity must be >= 0').nullable().optional()
  ),
  medicines: z.array(MedicineAssignEntrySchema).optional(),
  medicine_assign: MedicineAssignEntrySchema.optional(),
  med_id: z.coerce.number().int().positive().optional(),
  medicine_name: z.string().trim().min(1).optional(),
  replace_medicines: z.boolean().optional().default(false),
});

export type UpdateShelfByIdInput = z.infer<typeof UpdateShelfByIdSchema>;

export const AssignMedicinesToShelfSchema = z
  .object({
    pharmacy_id: z.coerce.number().int().positive().optional(),
    store_id: z.coerce.number().int().positive().optional(),
    medicines: z.array(MedicineAssignEntrySchema).optional(),
    medicine_assign: MedicineAssignEntrySchema.optional(),
    med_id: z.coerce.number().int().positive().optional(),
    medicine_name: z.string().trim().min(1).optional(),
    replace_medicines: z.boolean().optional().default(false),
  })
  .refine(
    (d) =>
      (d.medicines && d.medicines.length > 0) ||
      d.medicine_assign !== undefined ||
      d.med_id !== undefined ||
      d.medicine_name !== undefined,
    {
      message: 'At least one medicine (medicines, medicine_assign, med_id, or medicine_name) is required',
      path: ['medicines'],
    }
  );

export type AssignMedicinesToShelfInput = z.infer<typeof AssignMedicinesToShelfSchema>;

export const ShelfMedicinesQuerySchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
  shelf_id: z.coerce.number().int().positive().optional(),
  search: z.string().trim().optional(),
  view: z.enum(['grouped', 'flat']).default('grouped'),
  include_unassigned: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional()
    .default(false),
});

export type ShelfMedicinesQuery = z.infer<typeof ShelfMedicinesQuerySchema>;

export const ShelfScopeSchema = z.object({
  pharmacy_id: z.coerce.number().int().positive().optional(),
  store_id: z.coerce.number().int().positive().optional(),
});
