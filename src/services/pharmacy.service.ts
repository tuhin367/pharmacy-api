import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import {
  ListPharmaciesQuery,
  NearbyPharmaciesQuery,
  SearchPharmaciesQuery,
} from '../types/pharmacy.types';
import { HttpError } from '../utils/HttpError';

export interface PharmacyResultItem {
  pharmacy_id: number;
  store_id: number;
  pharmacy_name: string;
  owner_name: string | null;
  license_number: string | null;
  phone: string;
  email: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  status: string;
  created_at: Date | string;
  distance_km?: number | null;
  matched_terms?: string[];
  match_score?: number;
}

function roundDistance(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

function formatPharmacyRow(row: mysql.RowDataPacket): PharmacyResultItem {
  const item: PharmacyResultItem = {
    pharmacy_id: Number(row.pharmacy_id),
    store_id: Number(row.pharmacy_id),
    pharmacy_name: String(row.pharmacy_name),
    owner_name: row.owner_name ?? null,
    license_number: row.license_number ?? null,
    phone: String(row.phone),
    email: row.email ?? null,
    address: String(row.address),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    status: String(row.status),
    created_at: row.created_at,
  };

  if ('distance_km' in row) {
    item.distance_km = roundDistance(row.distance_km);
  }

  return item;
}

function tokenizeLocation(locationText: string): string[] {
  const rawTokens = locationText
    .toLowerCase()
    .split(/[\s,;|/\\\-]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);

  return Array.from(new Set(rawTokens));
}

const HAVERSINE_SQL = `
  (6371 * ACOS(LEAST(1, GREATEST(-1,
    COS(RADIANS(?)) * COS(RADIANS(p.latitude)) * COS(RADIANS(p.longitude) - RADIANS(?)) +
    SIN(RADIANS(?)) * SIN(RADIANS(p.latitude))
  ))))
`;

export class PharmacyService {
  /**
   * Lists pharmacies with optional shop name filter and status filter.
   */
  public async listPharmacies(query: ListPharmaciesQuery) {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.status !== 'All') {
      conditions.push('p.status = ?');
      params.push(query.status);
    }

    if (query.q) {
      conditions.push('LOWER(p.pharmacy_name) LIKE LOWER(?)');
      params.push(`%${query.q}%`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(query.limit);

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT p.pharmacy_id, p.pharmacy_name, u.full_name AS owner_name,
              p.license_number, p.phone, p.email, p.address,
              p.latitude, p.longitude, p.status, p.created_at
       FROM \`Pharmacy\` p
       LEFT JOIN \`User\` u ON p.user_id = u.user_id
       ${whereSql}
       ORDER BY p.pharmacy_name ASC
       LIMIT ?;`,
      params
    );

    const pharmacies = rows.map(formatPharmacyRow);
    return {
      query: query.q ?? null,
      status: query.status,
      count: pharmacies.length,
      pharmacies,
    };
  }

  /**
   * Searches pharmacy / shop names (exact, prefix, and partial matches).
   * Calculates distance_km when user latitude & longitude are optionally supplied.
   */
  public async searchPharmacies(query: SearchPharmaciesQuery) {
    const hasCoords = query.latitude !== undefined && query.longitude !== undefined;
    const params: unknown[] = [];

    const distanceSelect = hasCoords
      ? `, CASE
           WHEN p.latitude IS NOT NULL AND p.longitude IS NOT NULL
           THEN ${HAVERSINE_SQL}
           ELSE NULL
         END AS distance_km`
      : '';

    if (hasCoords) {
      params.push(query.latitude, query.longitude, query.latitude);
    }

    const conditions: string[] = ['LOWER(p.pharmacy_name) LIKE LOWER(?)'];
    params.push(`%${query.q}%`);

    if (query.status !== 'All') {
      conditions.push('p.status = ?');
      params.push(query.status);
    }

    // Rank exact match first (0), then prefix match (1), then substring match (2)
    params.push(query.q, `${query.q}%`, query.limit);

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT p.pharmacy_id, p.pharmacy_name, u.full_name AS owner_name,
              p.license_number, p.phone, p.email, p.address,
              p.latitude, p.longitude, p.status, p.created_at
              ${distanceSelect}
       FROM \`Pharmacy\` p
       LEFT JOIN \`User\` u ON p.user_id = u.user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY
         CASE
           WHEN LOWER(p.pharmacy_name) = LOWER(?) THEN 0
           WHEN LOWER(p.pharmacy_name) LIKE LOWER(?) THEN 1
           ELSE 2
         END ASC,
         p.pharmacy_name ASC
       LIMIT ?;`,
      params
    );

    const pharmacies = rows.map(formatPharmacyRow);
    return {
      query: query.q,
      status: query.status,
      count: pharmacies.length,
      pharmacies,
    };
  }

  /**
   * Finds nearby pharmacies based on either:
   * 1. User GPS coordinates (latitude & longitude) matched against Pharmacy coordinates within radius_km
   * 2. User text location/address (or logged-in user's saved default_address) matched against Pharmacy.address
   */
  public async getNearbyPharmacies(query: NearbyPharmaciesQuery, authenticatedUserId?: number) {
    const hasCoords = query.latitude !== undefined && query.longitude !== undefined;

    if (hasCoords) {
      const userLat = query.latitude as number;
      const userLng = query.longitude as number;
      const conditions: string[] = ['p.latitude IS NOT NULL', 'p.longitude IS NOT NULL'];
      const params: unknown[] = [userLat, userLng, userLat];

      if (query.status !== 'All') {
        conditions.push('p.status = ?');
        params.push(query.status);
      }

      params.push(query.radius_km, query.limit);

      const [rows] = await pool.query<mysql.RowDataPacket[]>(
        `SELECT *
         FROM (
           SELECT p.pharmacy_id, p.pharmacy_name, u.full_name AS owner_name,
                  p.license_number, p.phone, p.email, p.address,
                  p.latitude, p.longitude, p.status, p.created_at,
                  ${HAVERSINE_SQL} AS distance_km
           FROM \`Pharmacy\` p
           LEFT JOIN \`User\` u ON p.user_id = u.user_id
           WHERE ${conditions.join(' AND ')}
         ) AS nearby
         WHERE nearby.distance_km <= ?
         ORDER BY nearby.distance_km ASC, nearby.pharmacy_name ASC
         LIMIT ?;`,
        params
      );

      const pharmacies = rows.map(formatPharmacyRow);
      return {
        match_mode: 'coordinates' as const,
        user_location: {
          latitude: userLat,
          longitude: userLng,
          address: query.location ?? null,
          source: 'query' as const,
        },
        radius_km: query.radius_km,
        status: query.status,
        count: pharmacies.length,
        pharmacies,
      };
    }

    // Fallback to text-based location match (query.location or authenticated user's profile address)
    let resolvedLocation = query.location;
    let locationSource: 'query' | 'user_profile' = 'query';

    if (!resolvedLocation && authenticatedUserId) {
      resolvedLocation = await this.resolveUserSavedAddress(authenticatedUserId);
      if (resolvedLocation) {
        locationSource = 'user_profile';
      }
    }

    if (!resolvedLocation) {
      throw new HttpError(
        400,
        'User location is required. Provide latitude & longitude (or lat & lng), or a location/address query parameter (or sign in with a Customer default_address).'
      );
    }

    const tokens = tokenizeLocation(resolvedLocation);
    if (tokens.length === 0) {
      throw new HttpError(400, 'User location string must contain at least one valid location keyword');
    }

    const statusWhere = query.status !== 'All' ? 'WHERE p.status = ?' : '';
    const params: unknown[] = query.status !== 'All' ? [query.status] : [];

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT p.pharmacy_id, p.pharmacy_name, u.full_name AS owner_name,
              p.license_number, p.phone, p.email, p.address,
              p.latitude, p.longitude, p.status, p.created_at
       FROM \`Pharmacy\` p
       LEFT JOIN \`User\` u ON p.user_id = u.user_id
       ${statusWhere}
       ORDER BY p.pharmacy_name ASC;`,
      params
    );

    const userLocationLower = resolvedLocation.toLowerCase().trim();
    const matched = rows
      .map((row) => {
        const base = formatPharmacyRow(row);
        const addrLower = base.address.toLowerCase();
        const matchedTerms = tokens.filter((token) => addrLower.includes(token));
        const hasExactPhrase =
          addrLower.includes(userLocationLower) || userLocationLower.includes(addrLower);
        const score = matchedTerms.length + (hasExactPhrase ? 10 : 0);

        return {
          ...base,
          matched_terms: matchedTerms,
          match_score: score,
        };
      })
      .filter((item) => item.matched_terms.length > 0)
      .sort((a, b) => {
        if (b.match_score !== a.match_score) return b.match_score - a.match_score;
        if (b.matched_terms.length !== a.matched_terms.length) {
          return b.matched_terms.length - a.matched_terms.length;
        }
        return a.pharmacy_name.localeCompare(b.pharmacy_name);
      })
      .slice(0, query.limit);

    return {
      match_mode: 'address_match' as const,
      user_location: {
        latitude: null,
        longitude: null,
        address: resolvedLocation,
        source: locationSource,
      },
      matched_tokens: tokens,
      status: query.status,
      count: matched.length,
      pharmacies: matched,
    };
  }

  /**
   * Fetches details for a single pharmacy by pharmacy_id.
   */
  public async getPharmacyById(pharmacyId: number) {
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT p.pharmacy_id, p.pharmacy_name, u.full_name AS owner_name,
              p.license_number, p.phone, p.email, p.address,
              p.latitude, p.longitude, p.status, p.created_at
       FROM \`Pharmacy\` p
       LEFT JOIN \`User\` u ON p.user_id = u.user_id
       WHERE p.pharmacy_id = ?
       LIMIT 1;`,
      [pharmacyId]
    );

    if (rows.length === 0) {
      throw new HttpError(404, `Pharmacy not found for pharmacy_id=${pharmacyId}`);
    }

    return {
      pharmacy: formatPharmacyRow(rows[0]),
    };
  }

  /**
   * Looks up a saved address for a signed-in user (Customer.default_address first, then Pharmacy.address).
   */
  private async resolveUserSavedAddress(userId: number): Promise<string | undefined> {
    const [customerRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT default_address
       FROM \`Customer\`
       WHERE user_id = ? AND default_address IS NOT NULL AND TRIM(default_address) <> ''
       LIMIT 1;`,
      [userId]
    );
    if (customerRows.length > 0) {
      return String(customerRows[0].default_address).trim();
    }

    const [pharmacyRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT p.address
       FROM \`Pharmacy\` p
       LEFT JOIN \`Pharmacy_Worker\` pw ON pw.pharmacy_id = p.pharmacy_id AND pw.user_id = ?
       WHERE p.user_id = ? OR pw.user_id = ?
       LIMIT 1;`,
      [userId, userId, userId]
    );
    if (pharmacyRows.length > 0 && pharmacyRows[0].address) {
      return String(pharmacyRows[0].address).trim();
    }

    return undefined;
  }
}

export const pharmacyService = new PharmacyService();
