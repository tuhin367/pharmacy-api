import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import { ENV } from '../config/env';
import {
  JwtUserPayload,
  LoginInput,
  RegisterOwnerInput,
  RegisterUserInput,
} from '../types/auth.types';
import { HttpError } from '../utils/HttpError';

const BCRYPT_ROUNDS = 10;

interface AuthProfileResult {
  role: JwtUserPayload['role'];
  user: {
    user_id: number;
    full_name: string;
    email: string | null;
    phone: string;
    account_status: string;
    created_at: Date | string;
  };
  pharmacy: {
    pharmacy_id: number;
    store_id: number;
    pharmacy_name: string;
    license_number: string | null;
    address: string;
    status: string;
  } | null;
  worker: {
    worker_id: number;
    pharmacy_id: number;
    designation: string;
    joining_date: string;
    employment_status: string;
  } | null;
  customer: {
    customer_id: number;
    date_of_birth: string | null;
    default_address: string | null;
  } | null;
}

function signAuthToken(profile: AuthProfileResult): string {
  const payload: JwtUserPayload = {
    user_id: profile.user.user_id,
    role: profile.role,
    designation: profile.worker?.designation ?? null,
    pharmacy_id: profile.pharmacy?.pharmacy_id ?? profile.worker?.pharmacy_id ?? null,
    worker_id: profile.worker?.worker_id ?? null,
    customer_id: profile.customer?.customer_id ?? null,
  };

  return jwt.sign(payload, ENV.JWT_SECRET, {
    expiresIn: ENV.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

async function checkDuplicateUser(
  conn: mysql.PoolConnection,
  phone: string,
  email: string | null | undefined
): Promise<void> {
  const [existingUsers] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT user_id, phone, email
     FROM \`User\`
     WHERE phone = ? OR (? IS NOT NULL AND LOWER(email) = LOWER(?))
     LIMIT 1;`,
    [phone, email ?? null, email ?? null]
  );

  if (existingUsers.length > 0) {
    const existing = existingUsers[0];
    if (existing.phone === phone) {
      throw new HttpError(409, 'Mobile phone number is already registered');
    }
    throw new HttpError(409, 'Email address is already registered');
  }
}

async function fetchFullProfile(
  conn: mysql.PoolConnection | mysql.Pool,
  userId: number
): Promise<AuthProfileResult> {
  const [userRows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT user_id, full_name, email, phone, account_status, created_at
     FROM \`User\`
     WHERE user_id = ?
     LIMIT 1;`,
    [userId]
  );

  if (userRows.length === 0) {
    throw new HttpError(404, `User not found for user_id=${userId}`);
  }
  const u = userRows[0];

  const [ownedPharmacyRows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT pharmacy_id, pharmacy_name, license_number, address, status
     FROM \`Pharmacy\`
     WHERE user_id = ?
     LIMIT 1;`,
    [userId]
  );

  const [workerRows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT w.worker_id, w.pharmacy_id, w.designation,
            DATE_FORMAT(w.joining_date, '%Y-%m-%d') AS joining_date,
            w.employment_status,
            p.pharmacy_name, p.license_number, p.address, p.status AS pharmacy_status
     FROM \`Pharmacy_Worker\` w
     JOIN \`Pharmacy\` p ON w.pharmacy_id = p.pharmacy_id
     WHERE w.user_id = ?
     LIMIT 1;`,
    [userId]
  );

  const [customerRows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT customer_id,
            DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS date_of_birth,
            default_address
     FROM \`Customer\`
     WHERE user_id = ?
     LIMIT 1;`,
    [userId]
  );

  const ownedPharmacy = ownedPharmacyRows[0] ?? null;
  const workerRow = workerRows[0] ?? null;
  const customerRow = customerRows[0] ?? null;

  const pharmacy = ownedPharmacy
    ? {
        pharmacy_id: Number(ownedPharmacy.pharmacy_id),
        store_id: Number(ownedPharmacy.pharmacy_id),
        pharmacy_name: ownedPharmacy.pharmacy_name,
        license_number: ownedPharmacy.license_number ?? null,
        address: ownedPharmacy.address,
        status: ownedPharmacy.status,
      }
    : workerRow
      ? {
          pharmacy_id: Number(workerRow.pharmacy_id),
          store_id: Number(workerRow.pharmacy_id),
          pharmacy_name: workerRow.pharmacy_name,
          license_number: workerRow.license_number ?? null,
          address: workerRow.address,
          status: workerRow.pharmacy_status,
        }
      : null;

  const worker = workerRow
    ? {
        worker_id: Number(workerRow.worker_id),
        pharmacy_id: Number(workerRow.pharmacy_id),
        designation: workerRow.designation,
        joining_date: workerRow.joining_date,
        employment_status: workerRow.employment_status,
      }
    : null;

  const customer = customerRow
    ? {
        customer_id: Number(customerRow.customer_id),
        date_of_birth: customerRow.date_of_birth ?? null,
        default_address: customerRow.default_address ?? null,
      }
    : null;

  let role: JwtUserPayload['role'] = 'user';
  if (ownedPharmacy || worker?.designation.toLowerCase() === 'owner') {
    role = 'pharmacy_owner';
  } else if (worker) {
    role = 'staff';
  } else if (customer) {
    role = 'customer';
  }

  return {
    role,
    user: {
      user_id: Number(u.user_id),
      full_name: u.full_name,
      email: u.email ?? null,
      phone: u.phone,
      account_status: u.account_status,
      created_at: u.created_at,
    },
    pharmacy,
    worker,
    customer,
  };
}

export class AuthService {
  /**
   * Registers Account Type 1: Pharmacy Owner
   * Creates User, Pharmacy (linked via user_id), and Pharmacy_Worker (designation = 'Owner')
   */
  public async registerPharmacyOwner(input: RegisterOwnerInput) {
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      await checkDuplicateUser(conn, input.phone, input.email);

      if (input.license_number) {
        const [existingLicense] = await conn.query<mysql.RowDataPacket[]>(
          'SELECT pharmacy_id FROM `Pharmacy` WHERE license_number = ? LIMIT 1;',
          [input.license_number]
        );
        if (existingLicense.length > 0) {
          throw new HttpError(409, 'Drug license / registration number is already registered');
        }
      }

      const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

      const [userInsert] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO \`User\` (full_name, email, phone, password_hash, account_status)
         VALUES (?, ?, ?, ?, 'Active');`,
        [input.full_name, input.email ?? null, input.phone, passwordHash]
      );
      const userId = userInsert.insertId;

      const [pharmacyInsert] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO \`Pharmacy\` (
           user_id, pharmacy_name, license_number, phone, email, address, latitude, longitude, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active');`,
        [
          userId,
          input.pharmacy_name,
          input.license_number ?? null,
          input.phone,
          input.email ?? null,
          input.address,
          input.latitude ?? null,
          input.longitude ?? null,
        ]
      );
      const pharmacyId = pharmacyInsert.insertId;

      await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO \`Pharmacy_Worker\` (
           user_id, pharmacy_id, designation, joining_date, employment_status
         ) VALUES (?, ?, 'Owner', CURDATE(), 'Active');`,
        [userId, pharmacyId]
      );

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, new_value, description)
         VALUES (?, 'REGISTER_OWNER', 'Pharmacy', ?, ?, ?);`,
        [
          userId,
          pharmacyId,
          JSON.stringify({ pharmacy_id: pharmacyId, pharmacy_name: input.pharmacy_name, user_id: userId }),
          `Registered pharmacy '${input.pharmacy_name}' and owner '${input.full_name}'`,
        ]
      );

      await conn.commit();

      const profile = await fetchFullProfile(pool, userId);
      const token = signAuthToken(profile);

      return {
        success: true,
        message: 'Pharmacy & Owner account registered successfully.',
        token,
        ...profile,
      };
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[AuthService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Registers Account Type 2: User (Staff linked to Store ID, or Customer)
   */
  public async registerUser(input: RegisterUserInput) {
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      await checkDuplicateUser(conn, input.phone, input.email);

      const storeId = input.store_id ?? input.pharmacy_id;
      if (input.designation === 'Staff') {
        const [pharmacyRows] = await conn.query<mysql.RowDataPacket[]>(
          'SELECT pharmacy_id, status FROM `Pharmacy` WHERE pharmacy_id = ? LIMIT 1;',
          [storeId]
        );
        if (pharmacyRows.length === 0) {
          throw new HttpError(404, `Store / Pharmacy not found for store_id=${storeId}`);
        }
        if (pharmacyRows[0].status !== 'Active') {
          throw new HttpError(400, `Store ${storeId} is currently '${pharmacyRows[0].status}'`);
        }
      }

      const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

      const [userInsert] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO \`User\` (full_name, email, phone, password_hash, account_status)
         VALUES (?, ?, ?, ?, 'Active');`,
        [input.full_name, input.email ?? null, input.phone, passwordHash]
      );
      const userId = userInsert.insertId;

      if (input.designation === 'Staff') {
        await conn.query<mysql.ResultSetHeader>(
          `INSERT INTO \`Pharmacy_Worker\` (
             user_id, pharmacy_id, designation, joining_date, employment_status
           ) VALUES (?, ?, 'Staff', CURDATE(), 'Active');`,
          [userId, storeId]
        );
      } else {
        await conn.query<mysql.ResultSetHeader>(
          `INSERT INTO \`Customer\` (user_id, date_of_birth, default_address)
           VALUES (?, ?, ?);`,
          [userId, input.date_of_birth ?? null, input.default_address ?? null]
        );
      }

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, new_value, description)
         VALUES (?, 'REGISTER_USER', 'User', ?, ?, ?);`,
        [
          userId,
          userId,
          JSON.stringify({
            user_id: userId,
            designation: input.designation,
            store_id: input.designation === 'Staff' ? storeId : null,
          }),
          `Registered ${input.designation} account for '${input.full_name}'`,
        ]
      );

      await conn.commit();

      const profile = await fetchFullProfile(pool, userId);
      const token = signAuthToken(profile);

      return {
        success: true,
        message: `${input.designation} account registered successfully.`,
        token,
        ...profile,
      };
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[AuthService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Authenticates a user using Mobile Phone or Email and Password
   */
  public async login(input: LoginInput) {
    const identifier = (input.identifier ?? input.phone ?? input.email)!.trim();

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT user_id, password_hash, account_status
       FROM \`User\`
       WHERE phone = ? OR LOWER(email) = LOWER(?)
       LIMIT 1;`,
      [identifier, identifier]
    );

    if (rows.length === 0) {
      throw new HttpError(401, 'Invalid mobile phone/email or password');
    }

    const userRow = rows[0];
    const isPasswordValid = await bcrypt.compare(input.password, userRow.password_hash);

    if (!isPasswordValid) {
      throw new HttpError(401, 'Invalid mobile phone/email or password');
    }

    if (userRow.account_status !== 'Active') {
      throw new HttpError(403, `Account is ${userRow.account_status}`);
    }

    const userId = Number(userRow.user_id);
    const profile = await fetchFullProfile(pool, userId);
    const token = signAuthToken(profile);

    await pool.query(
      `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, description)
       VALUES (?, 'LOGIN', 'User', ?, ?);`,
      [userId, userId, `User '${profile.user.full_name}' signed in`]
    );

    return {
      success: true,
      message: 'Signed in successfully.',
      token,
      ...profile,
    };
  }

  /**
   * Fetches current authenticated user's profile directly from MySQL
   */
  public async getProfile(userId: number) {
    const profile = await fetchFullProfile(pool, userId);
    return {
      success: true,
      ...profile,
    };
  }
}

export const authService = new AuthService();
