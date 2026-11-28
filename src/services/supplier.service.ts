import mysql from 'mysql2/promise';
import { pool } from '../config/database';
import {
  CreateSupplierInput,
  SupplierListQuery,
  UpdateSupplierInput,
} from '../types/supplier.types';
import { HttpError } from '../utils/HttpError';

export interface SupplierRecord {
  supplier_id: number;
  pharmacy_id: number;
  supplier_name: string;
  company_name: string;
  phone: string | null;
  email: string | null;
  business_address: string;
  trade_license: string | null;
  percentage: number;
  is_verified: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapSupplierRow(row: mysql.RowDataPacket): SupplierRecord {
  return {
    supplier_id: Number(row.supplier_id),
    pharmacy_id: Number(row.pharmacy_id),
    supplier_name: row.supplier_name,
    company_name: row.company_name,
    phone: row.phone ?? null,
    email: row.email ?? null,
    business_address: row.business_address,
    trade_license: row.trade_license ?? null,
    percentage: Number(row.percentage),
    is_verified: Boolean(row.is_verified),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export class SupplierService {
  /**
   * Lists suppliers strictly for a specific pharmacy
   */
  public async listSuppliers(pharmacyId: number, query: SupplierListQuery) {
    const conditions: string[] = ['pharmacy_id = ?'];
    const params: unknown[] = [pharmacyId];

    if (query.search) {
      const pattern = `%${query.search}%`;
      conditions.push(
        '(supplier_name LIKE ? OR company_name LIKE ? OR trade_license LIKE ?)'
      );
      params.push(pattern, pattern, pattern);
    }

    if (query.is_verified !== undefined) {
      conditions.push('is_verified = ?');
      params.push(query.is_verified ? 1 : 0);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    params.push(query.limit);

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         supplier_id,
         pharmacy_id,
         supplier_name,
         company_name,
         phone,
         email,
         business_address,
         trade_license,
         CAST(percentage AS DOUBLE) AS percentage,
         is_verified,
         created_at,
         updated_at
       FROM \`Supplier\`
       ${whereClause}
       ORDER BY supplier_id DESC
       LIMIT ?;`,
      params
    );

    const suppliers = rows.map(mapSupplierRow);

    return {
      pharmacy_id: pharmacyId,
      total: suppliers.length,
      suppliers,
    };
  }

  /**
   * Retrieves a single supplier's details scoped to the requesting pharmacy
   */
  public async getSupplierById(supplierId: number, pharmacyId?: number) {
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         s.supplier_id,
         s.pharmacy_id,
         s.supplier_name,
         s.company_name,
         s.phone,
         s.email,
         s.business_address,
         s.trade_license,
         CAST(s.percentage AS DOUBLE) AS percentage,
         s.is_verified,
         s.created_at,
         s.updated_at,
         (SELECT COUNT(*) FROM \`Med_Batch\` b WHERE b.supplier_id = s.supplier_id) AS total_batches,
         (SELECT COUNT(*) FROM \`Purchase\` p WHERE p.supplier_id = s.supplier_id) AS total_purchases
       FROM \`Supplier\` s
       WHERE s.supplier_id = ?
       LIMIT 1;`,
      [supplierId]
    );

    if (rows.length === 0) {
      throw new HttpError(404, `Supplier not found for supplier_id=${supplierId}`);
    }

    const row = rows[0];
    if (pharmacyId !== undefined && Number(row.pharmacy_id) !== pharmacyId) {
      throw new HttpError(403, 'You do not have access to suppliers from another pharmacy');
    }

    return {
      success: true,
      supplier: {
        ...mapSupplierRow(row),
        total_batches: Number(row.total_batches ?? 0),
        total_purchases: Number(row.total_purchases ?? 0),
      },
    };
  }

  /**
   * Adds a new supplier directly into the Supplier table scoped to pharmacy_id
   * (Does not insert into User and does not store any password)
   */
  public async createSupplier(
    pharmacyId: number,
    input: CreateSupplierInput,
    createdByUserId?: number
  ) {
    const supplierName = (input.name ?? input.supplier_name ?? input.full_name)!;
    const businessAddress = (input.business_address ?? input.physical_location)!;
    const tradeLicense = input.trade_license ?? input.drug_licence ?? input.drug_license ?? null;

    const conn = await pool.getConnection();
    let supplierId: number;

    try {
      await conn.beginTransaction();

      // Verify pharmacy exists
      const [pharmacyRows] = await conn.query<mysql.RowDataPacket[]>(
        'SELECT pharmacy_id FROM `Pharmacy` WHERE pharmacy_id = ? LIMIT 1;',
        [pharmacyId]
      );
      if (pharmacyRows.length === 0) {
        throw new HttpError(404, `Pharmacy not found for pharmacy_id=${pharmacyId}`);
      }

      // Check duplicate trade_license within this pharmacy
      if (tradeLicense) {
        const [existingLicense] = await conn.query<mysql.RowDataPacket[]>(
          'SELECT supplier_id FROM `Supplier` WHERE pharmacy_id = ? AND trade_license = ? LIMIT 1;',
          [pharmacyId, tradeLicense]
        );
        if (existingLicense.length > 0) {
          throw new HttpError(
            409,
            'Drug licence / trade license is already registered for this pharmacy'
          );
        }
      }

      const [supplierInsert] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO \`Supplier\` (
           pharmacy_id, supplier_name, company_name, phone, email,
           business_address, trade_license, percentage, is_verified
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          pharmacyId,
          supplierName,
          input.company_name,
          input.phone ?? null,
          input.email ?? null,
          businessAddress,
          tradeLicense,
          input.percentage,
          input.is_verified ? 1 : 0,
        ]
      );
      supplierId = supplierInsert.insertId;

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, new_value, description)
         VALUES (?, 'INSERT', 'Supplier', ?, ?, ?);`,
        [
          createdByUserId ?? null,
          supplierId,
          JSON.stringify({
            supplier_id: supplierId,
            pharmacy_id: pharmacyId,
            supplier_name: supplierName,
            company_name: input.company_name,
            trade_license: tradeLicense,
            business_address: businessAddress,
            percentage: input.percentage,
            is_verified: input.is_verified,
          }),
          `Added supplier '${supplierName}' (${input.company_name}) for pharmacy_id=${pharmacyId}`,
        ]
      );

      await conn.commit();
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[SupplierService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }

    const { supplier } = await this.getSupplierById(supplierId, pharmacyId);
    return {
      success: true,
      message: 'Supplier added successfully.',
      supplier,
    };
  }

  /**
   * Updates supplier fields or verification status within the owning pharmacy
   */
  public async updateSupplier(
    supplierId: number,
    pharmacyId: number,
    input: UpdateSupplierInput,
    updatedByUserId?: number
  ) {
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const [rows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT supplier_id, pharmacy_id, supplier_name, company_name, phone, email,
                business_address, trade_license,
                CAST(percentage AS DOUBLE) AS percentage, is_verified
         FROM \`Supplier\`
         WHERE supplier_id = ?
         FOR UPDATE;`,
        [supplierId]
      );

      if (rows.length === 0) {
        throw new HttpError(404, `Supplier not found for supplier_id=${supplierId}`);
      }

      const current = rows[0];
      if (Number(current.pharmacy_id) !== pharmacyId) {
        throw new HttpError(403, 'You cannot modify a supplier belonging to another pharmacy');
      }

      const nextName = input.name ?? input.supplier_name ?? input.full_name ?? current.supplier_name;
      const nextCompany = input.company_name ?? current.company_name;
      const nextAddress = input.business_address ?? input.physical_location ?? current.business_address;
      const providedLicense =
        input.trade_license !== undefined
          ? input.trade_license
          : input.drug_licence !== undefined
            ? input.drug_licence
            : input.drug_license;
      const nextLicense = providedLicense !== undefined ? providedLicense : current.trade_license;
      const nextPercentage = input.percentage ?? Number(current.percentage);
      const nextVerified =
        input.is_verified !== undefined ? input.is_verified : Boolean(current.is_verified);
      const nextPhone = input.phone !== undefined ? input.phone : current.phone;
      const nextEmail = input.email !== undefined ? input.email : current.email;

      if (nextLicense && nextLicense !== current.trade_license) {
        const [dup] = await conn.query<mysql.RowDataPacket[]>(
          `SELECT supplier_id FROM \`Supplier\`
           WHERE pharmacy_id = ? AND trade_license = ? AND supplier_id <> ?
           LIMIT 1;`,
          [pharmacyId, nextLicense, supplierId]
        );
        if (dup.length > 0) {
          throw new HttpError(
            409,
            'Drug licence / trade license is already registered for this pharmacy'
          );
        }
      }

      await conn.query(
        `UPDATE \`Supplier\`
         SET supplier_name = ?, company_name = ?, phone = ?, email = ?,
             business_address = ?, trade_license = ?, percentage = ?, is_verified = ?
         WHERE supplier_id = ? AND pharmacy_id = ?;`,
        [
          nextName,
          nextCompany,
          nextPhone ?? null,
          nextEmail ?? null,
          nextAddress,
          nextLicense,
          nextPercentage,
          nextVerified ? 1 : 0,
          supplierId,
          pharmacyId,
        ]
      );

      await conn.query(
        `INSERT INTO \`Audit_Log\` (user_id, action_type, entity_name, entity_id, old_value, new_value, description)
         VALUES (?, 'UPDATE', 'Supplier', ?, ?, ?, ?);`,
        [
          updatedByUserId ?? null,
          supplierId,
          JSON.stringify({
            supplier_name: current.supplier_name,
            company_name: current.company_name,
            trade_license: current.trade_license,
            percentage: Number(current.percentage),
            is_verified: Boolean(current.is_verified),
          }),
          JSON.stringify({
            supplier_name: nextName,
            company_name: nextCompany,
            trade_license: nextLicense,
            percentage: nextPercentage,
            is_verified: nextVerified,
          }),
          `Updated supplier '${nextName}' (${nextCompany}) for pharmacy_id=${pharmacyId}`,
        ]
      );

      await conn.commit();
    } catch (err) {
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error('[SupplierService] Rollback failed:', rbErr);
      }
      throw err;
    } finally {
      conn.release();
    }

    const { supplier } = await this.getSupplierById(supplierId, pharmacyId);
    return {
      success: true,
      message: 'Supplier updated successfully.',
      supplier,
    };
  }
}

export const supplierService = new SupplierService();
