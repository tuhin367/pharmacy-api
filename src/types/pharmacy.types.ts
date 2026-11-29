import { z } from 'zod';

const OptionalTrimmedString = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().trim().optional()
);

const OptionalLatitude = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : val),
  z.coerce
    .number()
    .min(-90, 'latitude must be between -90 and 90')
    .max(90, 'latitude must be between -90 and 90')
    .optional()
);

const OptionalLongitude = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : val),
  z.coerce
    .number()
    .min(-180, 'longitude must be between -180 and 180')
    .max(180, 'longitude must be between -180 and 180')
    .optional()
);

export const PharmacyStatusFilterSchema = z.enum(['Active', 'Inactive', 'All']).default('Active');

function extractQueryAlias(raw: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
    if (value !== undefined && value !== null && typeof value !== 'string') {
      return value;
    }
  }
  return raw[keys[0]];
}

export const SearchPharmaciesQuerySchema = z.preprocess(
  (input) => {
    if (!input || typeof input !== 'object') return input;
    const raw = input as Record<string, unknown>;
    return {
      ...raw,
      q: extractQueryAlias(raw, ['q', 'name', 'shop_name', 'pharmacy_name', 'query']),
      latitude: raw.latitude ?? raw.lat,
      longitude: raw.longitude ?? raw.lng ?? raw.lon,
    };
  },
  z
    .object({
      q: z
        .string({ error: 'Search query "q" (or shop_name / pharmacy_name) is required' })
        .trim()
        .min(1, 'Search query "q" must be at least 1 character long')
        .max(150),
      latitude: OptionalLatitude,
      longitude: OptionalLongitude,
      status: PharmacyStatusFilterSchema,
      limit: z.coerce.number().int().positive().max(100).default(20),
    })
    .refine(
      (data) =>
        (data.latitude === undefined && data.longitude === undefined) ||
        (data.latitude !== undefined && data.longitude !== undefined),
      {
        message: 'Both latitude and longitude must be provided together when calculating distance',
        path: ['latitude'],
      }
    )
);

export type SearchPharmaciesQuery = z.infer<typeof SearchPharmaciesQuerySchema>;

export const NearbyPharmaciesQuerySchema = z.preprocess(
  (input) => {
    if (!input || typeof input !== 'object') return input;
    const raw = input as Record<string, unknown>;
    return {
      ...raw,
      latitude: raw.latitude ?? raw.lat,
      longitude: raw.longitude ?? raw.lng ?? raw.lon,
      location: extractQueryAlias(raw, [
        'location',
        'address',
        'user_location',
        'area',
        'city',
      ]),
    };
  },
  z
    .object({
      latitude: OptionalLatitude,
      longitude: OptionalLongitude,
      location: OptionalTrimmedString,
      radius_km: z.coerce
        .number()
        .positive('radius_km must be greater than 0')
        .max(500, 'radius_km cannot exceed 500 km')
        .default(10),
      status: PharmacyStatusFilterSchema,
      limit: z.coerce.number().int().positive().max(100).default(20),
    })
    .refine(
      (data) =>
        (data.latitude === undefined && data.longitude === undefined) ||
        (data.latitude !== undefined && data.longitude !== undefined),
      {
        message: 'Both latitude (or lat) and longitude (or lng) must be provided together',
        path: ['latitude'],
      }
    )
);

export type NearbyPharmaciesQuery = z.infer<typeof NearbyPharmaciesQuerySchema>;

export const ListPharmaciesQuerySchema = z.preprocess(
  (input) => {
    if (!input || typeof input !== 'object') return input;
    const raw = input as Record<string, unknown>;
    return {
      ...raw,
      q: extractQueryAlias(raw, ['q', 'name', 'shop_name', 'pharmacy_name', 'query']),
    };
  },
  z.object({
    q: OptionalTrimmedString,
    status: PharmacyStatusFilterSchema,
    limit: z.coerce.number().int().positive().max(100).default(50),
  })
);

export type ListPharmaciesQuery = z.infer<typeof ListPharmaciesQuerySchema>;
